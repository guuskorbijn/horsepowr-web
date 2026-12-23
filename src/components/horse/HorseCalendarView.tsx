'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Dialog } from '@/components/ui/Dialog';
import { useTranslation } from '@/i18n/LocaleProvider';
import { formatCalendarDate } from '@/services/format';
import { cn } from '@/lib/cn';
import type { CalendarEntry, HorseCalendarView as View, MonthCell, YearMonth } from '@/services/report/horseCalendar';

export interface EntryDetail {
  person: string | null;
  details: string | null;
  reason: string | null;
}

/** Monday-first weekday initials for the locale (2024-01-01 was a Monday). */
function weekdayLabels(locale: string): string[] {
  const fmt = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' });
  return Array.from({ length: 7 }, (_, i) => fmt.format(new Date(Date.UTC(2024, 0, 1 + i))));
}

/**
 * The F25 grid (client: day selection and the read-only item sheet). Every
 * value comes from the server page; nothing here writes.
 */
export function HorseCalendarView({
  horseId,
  view,
  anchorKey,
  todayKey,
  weeks,
  months,
  details,
  legend,
}: {
  horseId: string;
  view: View;
  anchorKey: string;
  todayKey: string;
  weeks: MonthCell[][];
  months: YearMonth[];
  details: Record<string, EntryDetail>;
  legend: Array<{ colour: string; label: string }>;
}) {
  const { t, locale } = useTranslation();
  const days = useMemo(() => weekdayLabels(locale), [locale]);
  const cells = useMemo(() => weeks.flat().filter((c) => c.inMonth), [weeks]);
  const initialDay =
    cells.find((c) => c.dayKey === anchorKey)?.dayKey ??
    cells.find((c) => c.dayKey === todayKey)?.dayKey ??
    cells.find((c) => c.entries.length > 0)?.dayKey ??
    cells[0]?.dayKey ??
    null;
  const [selected, setSelected] = useState<string | null>(initialDay);
  const [open, setOpen] = useState<CalendarEntry | null>(null);
  const dayEntries = cells.find((c) => c.dayKey === selected)?.entries ?? [];
  const status = (e: CalendarEntry): string => t(`planning.status.${e.status}`);

  return (
    <div className="no-print space-y-4">
      {view === 'month' ? (
        <>
          <div className="grid grid-cols-7 gap-1">
            {days.map((d) => (
              <div key={d} aria-hidden className="pb-1 text-center text-[12px] font-medium text-text-tertiary">
                {d}
              </div>
            ))}
            {weeks.flat().map((c) =>
              c.inMonth ? (
                <button
                  key={c.dayKey}
                  type="button"
                  aria-pressed={c.dayKey === selected}
                  aria-label={`${formatCalendarDate(c.dayKey)}, ${t('horseCalendar.count').replace('{n}', String(c.entries.length))}`}
                  onClick={() => setSelected(c.dayKey)}
                  className={cn(
                    'flex min-h-16 flex-col items-start gap-1 rounded-md border p-1.5 text-left',
                    c.dayKey === selected ? 'border-primary bg-surface-muted' : 'border-line hover:bg-surface-muted',
                  )}
                >
                  <span
                    className={cn(
                      'text-[12px] tabular-nums',
                      c.dayKey === todayKey ? 'font-semibold text-primary' : 'text-text-secondary',
                    )}
                  >
                    {c.day}
                  </span>
                  <span className="flex flex-wrap gap-0.5" aria-hidden>
                    {c.entries.slice(0, 6).map((e) => (
                      <span key={e.key} className="h-2 w-2 rounded-full" style={{ backgroundColor: e.colour }} />
                    ))}
                  </span>
                </button>
              ) : (
                <div key={c.dayKey} aria-hidden className="min-h-16" />
              ),
            )}
          </div>
          {selected !== null ? (
            <section aria-live="polite">
              <h3 className="mb-2 text-[14px] font-semibold text-text-primary">{formatCalendarDate(selected)}</h3>
              {dayEntries.length === 0 ? (
                <p className="text-[13px] text-text-secondary">{t('horseCalendar.emptyDay')}</p>
              ) : (
                <ul className="divide-y divide-line" data-testid="calendar-day-list">
                  {dayEntries.map((e) => (
                    <li key={e.key}>
                      <button
                        type="button"
                        onClick={() => setOpen(e)}
                        className="flex min-h-11 w-full items-center gap-3 py-2 text-left hover:bg-surface-muted"
                      >
                        <span aria-hidden className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: e.colour }} />
                        <span className="flex-1">
                          <span className="block text-[14px] text-text-primary">{e.title || e.label}</span>
                          <span className="block text-[12px] text-text-secondary">
                            {[e.time, e.label, status(e)].filter(Boolean).join(' · ')}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ) : null}
        </>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {months.map((m) => {
            const name = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' }).format(
              new Date(Date.UTC(2024, m.month - 1, 1)),
            );
            return (
              <div key={m.month}>
                <p className="mb-1 text-[13px] font-semibold capitalize text-text-primary">{name}</p>
                <div className="grid grid-cols-7 gap-0.5">
                  {Array.from({ length: m.offset }, (_, i) => (
                    <span key={`b${i}`} aria-hidden />
                  ))}
                  {m.days.map((d) => (
                    <Link
                      key={d.dayKey}
                      href={`/horses/${horseId}/calendar?view=month&date=${d.dayKey}`}
                      aria-label={`${formatCalendarDate(d.dayKey)}, ${t('horseCalendar.count').replace('{n}', String(d.count))}`}
                      className="flex h-6 items-center justify-center rounded-sm text-[10px] tabular-nums text-text-secondary hover:bg-surface-muted"
                      style={d.colours.length > 0 ? { boxShadow: `inset 0 -3px 0 ${d.colours[0]}` } : undefined}
                    >
                      {Number(d.dayKey.slice(8))}
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
      {legend.length > 0 ? (
        <ul aria-label={t('horseCalendar.legend')} className="flex flex-wrap gap-x-4 gap-y-1.5">
          {legend.map((l) => (
            <li key={l.colour} className="flex items-center gap-1.5 text-[12px] text-text-secondary">
              <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: l.colour }} />
              {l.label}
            </li>
          ))}
        </ul>
      ) : null}
      <Dialog open={open !== null} onClose={() => setOpen(null)} title={open ? open.title || open.label : ''}>
        {open ? <EntrySheet entry={open} detail={details[open.key]} horseId={horseId} status={status(open)} /> : null}
      </Dialog>
    </div>
  );
}

function EntrySheet({
  entry,
  detail,
  horseId,
  status,
}: {
  entry: CalendarEntry;
  detail: EntryDetail | undefined;
  horseId: string;
  status: string;
}) {
  const { t } = useTranslation();
  return (
    <div className="space-y-3 text-[14px] text-text-primary">
      <p className="text-text-secondary">
        {[formatCalendarDate(entry.dayKey), entry.time, entry.label, status].filter(Boolean).join(' · ')}
      </p>
      {detail?.person ? <p>{detail.person}</p> : null}
      {detail?.reason ? <p className="text-text-secondary">{detail.reason}</p> : null}
      <p className="whitespace-pre-wrap">{detail?.details ?? t('horseCalendar.noDetails')}</p>
      {entry.ref.kind === 'event' ? (
        <Link className="underline" href={`/horses/${horseId}/agenda?view=day&date=${entry.dayKey}`}>
          {t('agenda.title')}
        </Link>
      ) : (
        <Link className="underline" href={`/horses/${horseId}`}>
          {t('horseCalendar.openHorse')}
        </Link>
      )}
    </div>
  );
}
