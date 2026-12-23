'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { StatusPill, type PillTone } from '@/components/ui/StatusPill';
import { useTranslation } from '@/i18n/LocaleProvider';
import { usePlanningActions } from '@/hooks/usePlanningActions';
import { formatDayKey, formatDayRange, formatTime } from '@/services/format';
import { shiftAgenda } from '@/services/calendar/agendaService';
import { buildPlanningBoard, EMPTY_BOARD_FILTERS, type BoardItem } from '@/services/planning/planningBoard';
import { personWeekKeys } from '@/services/planning/riderBoard';
import type { PlanningPayload } from '@/services/planning/planningLoader';
import type { Person } from '@/types/people';
import type { CalendarEventStatus } from '@/types/calendar';
import { PlanItemDialog } from './PlanItemDialog';

const TONE: Record<CalendarEventStatus, PillTone> = { planned: 'info', done: 'success', not_done: 'warning', cancelled: 'muted' };

/** One person's week: per day the horses, what and when, with done / not done. */
export function RiderBoardScreen({ payload, person, canEdit }: { payload: PlanningPayload; person: Person; canEdit: boolean }) {
  const { t } = useTranslation();
  const { busy, error, notice, setError, saveItem, masters } = usePlanningActions(payload);
  const [openKey, setOpenKey] = useState<string | null>(null);

  const itemsByKey = useMemo(() => {
    const board = buildPlanningBoard({
      weekStartKey: payload.weekStartKey,
      occurrences: payload.occurrences,
      horses: payload.horses,
      people: payload.people,
      activityTypes: payload.activityTypes,
      filters: EMPTY_BOARD_FILTERS,
    });
    return new Map<string, BoardItem>(
      board.rows.flatMap((r) => r.cells.flat()).concat(board.stableWide.flat()).map((i) => [i.key, i]),
    );
  }, [payload]);
  const perDay = useMemo(() => personWeekKeys(payload.occurrences, person, payload.days), [payload, person]);
  const horseName = new Map(payload.horses.map((h) => [h.id, h.name]));
  const openItem = openKey ? (itemsByKey.get(openKey) ?? null) : null;
  const base = `/planning/people/${person.id}`;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Link href={`${base}?week=${shiftAgenda('week', payload.weekStartKey, -1)}`} aria-label={t('agenda.previousWeek')} className="flex h-10 w-10 items-center justify-center rounded-md hover:bg-surface-muted"><ChevronLeft size={18} /></Link>
        <p className="text-[14px] font-medium text-text-primary">{formatDayRange(payload.weekStartKey, payload.days[6]!)}</p>
        <Link href={`${base}?week=${shiftAgenda('week', payload.weekStartKey, 1)}`} aria-label={t('agenda.nextWeek')} className="flex h-10 w-10 items-center justify-center rounded-md hover:bg-surface-muted"><ChevronRight size={18} /></Link>
      </div>
      {notice ? <p role="status" className="rounded-md bg-surface-muted px-3 py-2 text-[13px]">{notice}</p> : null}
      {error && openKey === null ? <p role="alert" className="text-[13px] text-danger">{error}</p> : null}

      {payload.days.map((day, i) => {
        const keys = perDay[i] ?? [];
        return (
          <section key={day} aria-label={formatDayKey(day)} className="rounded-lg border border-line bg-surface">
            <h2 className={`border-b border-line px-4 py-2 text-[13px] font-semibold ${day === payload.todayKey ? 'text-primary' : 'text-text-primary'}`}>
              {formatDayKey(day)}
            </h2>
            {keys.length === 0 ? (
              <p className="px-4 py-3 text-[13px] text-text-tertiary">{t('planning.riderNothing')}</p>
            ) : (
              <ul>
                {keys.map((key) => {
                  const item = itemsByKey.get(key);
                  if (!item) return null;
                  return (
                    <li key={key} className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-2.5 last:border-b-0" data-testid="rider-item">
                      <span className="w-16 tabular text-[13px] text-text-secondary">{item.allDay ? t('planning.allDay') : formatTime(item.startsAt, item.timeZone)}</span>
                      <span className="min-w-40 font-medium text-text-primary">{item.horseId ? (horseName.get(item.horseId) ?? '') : t('planning.wholeStable')}</span>
                      <span className="flex-1 text-[13px] text-text-secondary">{item.activityLabel ?? item.title}</span>
                      <StatusPill tone={TONE[item.status]}>{t(`planning.status.${item.status}`)}</StatusPill>
                      {item.notDoneReason ? <span className="text-[12px] text-text-secondary">{t(`planning.reason.${item.notDoneReason}`)}</span> : null}
                      {canEdit ? (
                        <span className="flex gap-1.5">
                          {item.status !== 'done' ? (
                            <Button size="sm" variant="secondary" disabled={busy} onClick={() => void saveItem(key, { outcome: { status: 'done' } })}>{t('planning.markDone')}</Button>
                          ) : null}
                          <Button size="sm" variant="ghost" onClick={() => { setError(null); setOpenKey(key); }}>{t('planning.markNotDone')}…</Button>
                        </span>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}

      <PlanItemDialog
        key={openKey ?? 'none'}
        item={openItem}
        horseName={openItem?.horseId ? (horseName.get(openItem.horseId) ?? null) : null}
        note={openItem && !openItem.recurring ? (masters.get(openItem.eventId)?.not_done_note ?? null) : null}
        people={payload.people}
        canEdit={canEdit}
        busy={busy}
        error={error}
        onClose={() => setOpenKey(null)}
        onSave={(edit) => {
          if (openItem) void saveItem(openItem.key, edit).then((ok) => ok && setOpenKey(null));
        }}
      />
    </div>
  );
}
