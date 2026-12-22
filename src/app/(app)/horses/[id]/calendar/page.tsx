import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card, CardBody } from '@/components/ui/Card';
import { ErrorState } from '@/components/ui/states';
import { SegmentedNav } from '@/components/ui/Segmented';
import { ReportExportButtons } from '@/components/report/ReportExportButtons';
import { ReportTableView } from '@/components/report/ReportTableView';
import { HorseCalendarView, type EntryDetail } from '@/components/horse/HorseCalendarView';
import { getServerSupabase } from '@/lib/supabase/server';
import { requireSessionContext } from '@/lib/session';
import { loadOrgHorse } from '@/lib/orgHorse.server';
import { getReaderTimeZone } from '@/lib/readerTimeZone.server';
import { getServerLocale, getServerT } from '@/i18n/server';
import { log } from '@/lib/log';
import { formatCalendarDate } from '@/services/format';
import { civilDayKey, parseCivilDayKey } from '@/services/time/civilDate';
import { utcToZonedCivil } from '@/services/time/timezone';
import { webReportLabel } from '@/services/report/reportParams';
import { loadActivityReport, type ReportPayload } from '@/services/report/reportLoader';
import {
  calendarPeriod,
  legend,
  monthGrid,
  shiftAnchor,
  toEntries,
  yearSummary,
  type HorseCalendarView as View,
} from '@/services/report/horseCalendar';

type Search = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined): string | undefined => (Array.isArray(v) ? v[0] : v);

/**
 * F25 horse calendar: one horse's agenda (training, competition, visits) and
 * health & care records by month or year, coloured per activity type / care
 * kind. Derived and read-only — the same rows as the activity report, so the
 * PDF (print) is that report's table for the period. RLS scopes the reads: an
 * owner only reaches its own horses, a vet sees but cannot change anything.
 */
export default async function HorseCalendarPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Search>;
}) {
  const [{ id }, query, t, locale, ctx, reader] = await Promise.all([
    params,
    searchParams,
    getServerT(),
    getServerLocale(),
    requireSessionContext(),
    getReaderTimeZone(),
  ]);
  const result = await loadOrgHorse(id, 'horse calendar');
  if (result.status === 'not-found') notFound();

  const back = (
    <Link
      href={`/horses/${id}`}
      className="no-print mb-4 inline-flex min-h-11 items-center gap-1.5 text-[13px] text-text-secondary hover:text-text-primary"
    >
      <ArrowLeft size={15} /> {result.status === 'ok' ? result.horse.name : t('nav.horses')}
    </Link>
  );
  if (result.status === 'error' || !ctx.org) {
    return (
      <>
        {back}
        <ErrorState description={t('horses.detailErrorLoad')} />
      </>
    );
  }

  const view: View = first(query.view) === 'year' ? 'year' : 'month';
  const todayKey = civilDayKey(utcToZonedCivil(new Date().toISOString(), reader.timeZone));
  const requested = first(query.date);
  const anchorKey = requested !== undefined && parseCivilDayKey(requested) ? requested : todayKey;
  const period = calendarPeriod(view, anchorKey);
  const label = webReportLabel(t);

  let payload: ReportPayload | null = null;
  try {
    payload = await loadActivityReport(await getServerSupabase(), {
      orgId: ctx.org.id,
      // Every kind; empty statuses = everything but cancelled (as in the app).
      filters: { ...period, horseIds: new Set([id]), kind: 'all', statuses: new Set() },
      readerTimeZone: reader.timeZone,
      label,
      formatDay: formatCalendarDate,
    });
  } catch (err: unknown) {
    log.error('horse calendar: could not load', { horseId: id, error: err instanceof Error ? err.message : String(err) });
  }

  const href = (v: View, date: string): string => `/horses/${id}/calendar?view=${v}&date=${date}`;
  const monthFmt = new Intl.DateTimeFormat(locale, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const anchor = parseCivilDayKey(anchorKey)!;
  const title =
    view === 'year' ? String(anchor.year) : monthFmt.format(new Date(Date.UTC(anchor.year, anchor.month - 1, 1)));
  const periodText = `${formatCalendarDate(period.fromKey)} – ${formatCalendarDate(period.toKey)}`;

  const entries = payload ? toEntries(payload.rows) : [];
  const details: Record<string, EntryDetail> = Object.fromEntries(
    (payload?.rows ?? []).map((r) => [
      r.key,
      { person: r.person, details: r.details, reason: r.reason ? label(r.reason) : null },
    ]),
  );
  const colours = legend(entries, (g) => t(`horseCalendar.group.${g.replace(':', '_')}`));

  return (
    <>
      {back}
      <PageHeader title={`${t('horseCalendar.title')} · ${result.horse.name}`} description={periodText} />
      <div className="print-only mb-4">
        <h1 className="text-[20px] font-semibold">
          {t('horseCalendar.title')} · {result.horse.name}
        </h1>
        <p className="text-[13px]">
          {periodText} · {t('report.generated').replace('{date}', formatCalendarDate(todayKey))}
        </p>
      </div>
      {payload === null ? (
        <ErrorState description={t('report.loadError')} />
      ) : (
        <Card>
          <CardBody className="space-y-4">
            <div className="no-print flex flex-wrap items-center justify-between gap-3">
              <SegmentedNav
                label={t('horseCalendar.viewLabel')}
                value={view}
                options={[
                  { value: 'month', label: t('horseCalendar.month'), href: href('month', anchorKey) },
                  { value: 'year', label: t('horseCalendar.year'), href: href('year', anchorKey) },
                ]}
              />
              <nav className="flex items-center gap-2" aria-label={t('horseCalendar.viewLabel')}>
                <Link
                  className="inline-flex h-11 items-center rounded-md border border-line-strong px-3 text-[13px] text-text-primary hover:bg-surface-muted"
                  href={href(view, shiftAnchor(view, anchorKey, -1))}
                >
                  {t('horseCalendar.previous')}
                </Link>
                <span className="min-w-[9rem] text-center text-[15px] font-semibold capitalize text-text-primary" data-testid="calendar-title">
                  {title}
                </span>
                <Link
                  className="inline-flex h-11 items-center rounded-md border border-line-strong px-3 text-[13px] text-text-primary hover:bg-surface-muted"
                  href={href(view, shiftAnchor(view, anchorKey, 1))}
                >
                  {t('horseCalendar.next')}
                </Link>
              </nav>
              <ReportExportButtons
                table={payload.table}
                fileName={`horse-calendar-${period.fromKey}-${period.toKey}.xlsx`}
                sheetName={t('horseCalendar.title')}
                disabled={payload.rows.length === 0}
              />
            </div>
            <p className="no-print text-[13px] text-text-secondary" data-testid="calendar-count">
              {t('horseCalendar.count').replace('{n}', String(entries.length))}
            </p>
            <HorseCalendarView
              horseId={id}
              view={view}
              anchorKey={anchorKey}
              todayKey={todayKey}
              weeks={view === 'month' ? monthGrid(anchorKey, entries) : []}
              months={view === 'year' ? yearSummary(anchorKey, entries) : []}
              details={details}
              legend={colours}
            />
            <ReportTableView table={payload.table} printOnly />
          </CardBody>
        </Card>
      )}
    </>
  );
}
