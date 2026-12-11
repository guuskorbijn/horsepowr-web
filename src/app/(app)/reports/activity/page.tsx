import { FileSpreadsheet } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card, CardBody } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input, Field } from '@/components/ui/Input';
import { Select } from '@/components/ui/FormControls';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { ReportExportButtons } from '@/components/report/ReportExportButtons';
import { getServerSupabase } from '@/lib/supabase/server';
import { requireSessionContext } from '@/lib/session';
import { getReaderTimeZone } from '@/lib/readerTimeZone.server';
import { getServerT } from '@/i18n/server';
import { log } from '@/lib/log';
import { formatCalendarDate } from '@/services/format';
import { civilDayKey } from '@/services/time/civilDate';
import { utcToZonedCivil } from '@/services/time/timezone';
import { PERIOD_PRESETS, REPORT_KINDS, REPORT_STATUSES } from '@/services/report/activityReport';
import { parseReportParams, reportFileName, webReportLabel, type ReportSearchParams } from '@/services/report/reportParams';
import { loadActivityReport, type ReportPayload } from '@/services/report/reportLoader';

/** Rows shown on screen; Excel and the printed PDF always have all of them. */
const PREVIEW_ROWS = 500;

/**
 * Activity report: per horse(s), kind, status and period → table, Excel and
 * PDF (print). Filters are a plain GET form, so a report is a shareable URL.
 */
export default async function ActivityReportPage({ searchParams }: { searchParams: Promise<ReportSearchParams> }) {
  const [params, t, ctx, reader] = await Promise.all([searchParams, getServerT(), requireSessionContext(), getReaderTimeZone()]);
  const todayKey = civilDayKey(utcToZonedCivil(new Date().toISOString(), reader.timeZone));
  const parsed = parseReportParams(params, todayKey);
  const { filters } = parsed;
  const label = webReportLabel(t);

  let payload: ReportPayload | null = null;
  let failed = false;
  if (ctx.org) {
    try {
      payload = await loadActivityReport(await getServerSupabase(), {
        orgId: ctx.org.id,
        filters,
        readerTimeZone: reader.timeZone,
        label,
        formatDay: formatCalendarDate,
      });
    } catch (err: unknown) {
      log.error('report: could not load', { error: err instanceof Error ? err.message : String(err) });
      failed = true;
    }
  }

  const period = `${formatCalendarDate(filters.fromKey)} – ${formatCalendarDate(filters.toKey)}`;
  return (
    <>
      <PageHeader title={t('report.title')} description={t('report.description')} />
      <div className="print-only mb-4">
        <h1 className="text-[20px] font-semibold">{t('report.title')}</h1>
        <p className="text-[13px]">
          {period} · {t('report.generated').replace('{date}', formatCalendarDate(todayKey))}
        </p>
      </div>

      <Card className="no-print mb-6">
        <CardBody>
          <form method="get" className="space-y-4" data-testid="report-filters">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
              <Field label={t('report.period')} htmlFor="report-preset">
                <Select id="report-preset" name="preset" defaultValue={parsed.preset ?? ''}>
                  {PERIOD_PRESETS.map((p) => (
                    <option key={p} value={p}>
                      {t(`report.preset.${p}`)}
                    </option>
                  ))}
                  <option value="">{t('report.custom')}</option>
                </Select>
              </Field>
              <Field label={t('report.from')} htmlFor="report-from">
                <Input id="report-from" name="from" type="date" defaultValue={filters.fromKey} />
              </Field>
              <Field label={t('report.to')} htmlFor="report-to">
                <Input id="report-to" name="to" type="date" defaultValue={filters.toKey} />
              </Field>
              <Field label={t('report.kindLabel')} htmlFor="report-kind">
                <Select id="report-kind" name="kind" defaultValue={filters.kind}>
                  {REPORT_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {t(`report.kind.${k}`)}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <fieldset>
              <legend className="mb-2 text-[13px] font-medium text-text-primary">{t('report.statusLabel')}</legend>
              <div className="flex flex-wrap gap-4">
                {REPORT_STATUSES.map((s) => (
                  <label key={s} className="flex items-center gap-2 text-[14px] text-text-primary">
                    <input type="checkbox" name="status" value={s} defaultChecked={filters.statuses.has(s)} />
                    {t(`planning.status.${s}`)}
                  </label>
                ))}
              </div>
            </fieldset>
            {payload !== null && payload.horses.length > 1 ? (
              <fieldset>
                <legend className="mb-2 text-[13px] font-medium text-text-primary">{t('report.horsesLabel')}</legend>
                <div className="grid max-h-40 grid-cols-2 gap-x-4 gap-y-1.5 overflow-y-auto sm:grid-cols-4">
                  {payload.horses.map((h) => (
                    <label key={h.id} className="flex items-center gap-2 text-[14px] text-text-primary">
                      <input type="checkbox" name="horse" value={h.id} defaultChecked={filters.horseIds?.has(h.id) ?? false} />
                      {h.name}
                    </label>
                  ))}
                </div>
              </fieldset>
            ) : null}
            {!parsed.periodValid ? <p role="alert" className="text-[13px] text-danger">{t('report.errorPeriod')}</p> : null}
            <div className="flex justify-end">
              <Button type="submit" size="sm">
                {t('report.apply')}
              </Button>
            </div>
          </form>
        </CardBody>
      </Card>

      {failed ? (
        <ErrorState description={t('report.loadError')} />
      ) : payload === null ? (
        <EmptyState icon={<FileSpreadsheet size={28} />} title={t('stable.emptyTitle')} description={t('stable.emptyDescription')} />
      ) : (
        <Card>
          <CardBody>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <p className="text-[13px] text-text-secondary" data-testid="report-summary">
                {period} · {t('report.rowCount').replace('{n}', String(payload.report.rowCount))} ·{' '}
                {t('report.horseCount').replace('{n}', String(payload.report.horseCount))} ·{' '}
                {REPORT_STATUSES.map((s) => `${t(`planning.status.${s}`)} ${payload.report.totals[s]}`).join(' · ')}
              </p>
              <ReportExportButtons
                table={payload.table}
                fileName={reportFileName(filters.fromKey, filters.toKey)}
                sheetName={t('report.title')}
                disabled={payload.report.rowCount === 0}
              />
            </div>
            {payload.report.rowCount === 0 ? (
              <EmptyState title={t('report.emptyTitle')} description={t('report.emptySubtitle')} />
            ) : (
              <>
                {payload.report.rowCount > PREVIEW_ROWS ? (
                  <p className="no-print mb-2 text-[13px] text-text-secondary">
                    {t('report.previewLimited')
                      .replace('{n}', String(PREVIEW_ROWS))
                      .replace('{total}', String(payload.report.rowCount))}
                  </p>
                ) : null}
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[13px]" data-testid="report-table">
                    <thead>
                      <tr className="border-b border-line text-text-tertiary">
                        {payload.table.columns.map((c) => (
                          <th key={c} className="px-2 py-1.5 font-medium">
                            {c}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {/* Beyond the preview, rows are hidden on screen but printed, so the PDF is complete. */}
                      {payload.table.rows.map((row, i) => (
                        <tr key={i} className={`border-b border-line align-top${i >= PREVIEW_ROWS ? ' hidden print:table-row' : ''}`}>
                          {row.map((cell, j) => (
                            <td key={j} className="px-2 py-1.5 text-text-primary">
                              {cell ?? ''}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </CardBody>
        </Card>
      )}
    </>
  );
}
