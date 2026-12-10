'use client';

import { useMemo, useState, type DragEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronLeft, ChevronRight, Copy, Plus } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/FormControls';
import { useTranslation } from '@/i18n/LocaleProvider';
import { usePersistentState } from '@/hooks/usePersistentState';
import { getBrowserSupabase } from '@/lib/supabase/browser';
import { log } from '@/lib/log';
import { cn } from '@/lib/cn';
import { formatDayRange } from '@/services/format';
import { shiftAgenda } from '@/services/calendar/agendaService';
import { horseTimeZone } from '@/services/calendar/defaultTimeZone';
import {
  buildPlanningBoard,
  EMPTY_BOARD_FILTERS,
  type BoardFilters,
  type BoardItem,
} from '@/services/planning/planningBoard';
import { bulkAssignTargets, movePatch, outcomePatch, type QuickAddDraft } from '@/services/planning/boardActions';
import { applyToMany, copyWeek, editorOf, quickAdd, type WriteSummary } from '@/services/planning/planningWrites';
import type { PlanningPayload } from '@/services/planning/planningLoader';
import { ACTIVITY_KINDS, type ActivityKind } from '@/types/people';
import type { EventOccurrence } from '@/types/calendar';
import { BoardChip } from './BoardChip';
import { QuickAddDialog, type QuickAddTarget } from './QuickAddDialog';
import { PlanItemDialog, type PlanItemEdit } from './PlanItemDialog';

/** Chips shown per cell before "+n". */
const CELL_LIMIT = 3;

/**
 * Horses × days for one week. Alphabetical, no ranking, no attention colour.
 * Data arrives in ONE payload (one range read); this component only filters,
 * lays out and writes.
 */
export function PlanningBoardScreen({
  payload,
  canEdit,
  orgId,
  userId,
  readerTimeZone,
}: {
  payload: PlanningPayload;
  canEdit: boolean;
  orgId: string;
  userId: string;
  readerTimeZone: string;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const [filters, setFilters] = usePersistentState<BoardFilters>(`planning:filters:v1:${userId}`, EMPTY_BOARD_FILTERS);
  const [selectedKeys, setSelectedKeys] = useState<ReadonlySet<string>>(new Set());
  const [selectedHorses, setSelectedHorses] = useState<ReadonlySet<string>>(new Set());
  const [quickAddTarget, setQuickAddTarget] = useState<QuickAddTarget | null>(null);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [bulkPerson, setBulkPerson] = useState('');
  const [bulkDay, setBulkDay] = useState('');

  const board = useMemo(
    () =>
      buildPlanningBoard({
        weekStartKey: payload.weekStartKey,
        occurrences: payload.occurrences,
        horses: payload.horses,
        people: payload.people,
        activityTypes: payload.activityTypes,
        filters,
      }),
    [payload, filters],
  );
  const occurrenceByKey = useMemo(
    () => new Map<string, EventOccurrence>(payload.occurrences.map((o) => [o.key, o])),
    [payload.occurrences],
  );
  const masters = useMemo(() => new Map(payload.events.map((e) => [e.id, e])), [payload.events]);
  const horseName = useMemo(() => new Map(payload.horses.map((h) => [h.id, h.name])), [payload.horses]);
  const personName = useMemo(() => new Map(payload.people.map((p) => [p.id, p.display_name])), [payload.people]);

  const itemLabel = (item: BoardItem): string =>
    [
      item.title,
      item.personId ? personName.get(item.personId) : null,
      t(`planning.status.${item.status}`),
      item.notDoneReason ? t(`planning.reason.${item.notDoneReason}`) : null,
    ]
      .filter((p): p is string => typeof p === 'string' && p.length > 0)
      .join(' · ');

  /** Selected chips plus every non-cancelled item of the selected horses. */
  const bulkTargets = (): EventOccurrence[] => {
    const byKey = new Map<string, EventOccurrence>();
    for (const key of selectedKeys) {
      const o = occurrenceByKey.get(key);
      if (o) byKey.set(key, o);
    }
    const weekKeys = new Set(board.rows.flatMap((r) => r.cells.flat().map((i) => i.key)));
    const horseItems = bulkAssignTargets(
      payload.occurrences.filter((o) => weekKeys.has(o.key)),
      selectedHorses,
    );
    for (const o of horseItems) byKey.set(o.key, o);
    return [...byKey.values()];
  };

  const finish = async (summary: WriteSummary, okMessage: string): Promise<void> => {
    if (summary.conflicts.length > 0) {
      const first = summary.conflicts[0]!;
      const editor = await editorOf(getBrowserSupabase(), first);
      const who = editor ? (payload.profileNames[editor] ?? t('planning.someoneElse')) : t('planning.someoneElse');
      setNotice(t('planning.conflict').replace('{name}', who).replace('{n}', String(summary.conflicts.length)));
    } else {
      setNotice(okMessage.replace('{n}', String(summary.written)));
    }
    setSelectedKeys(new Set());
    setSelectedHorses(new Set());
    router.refresh();
  };

  const run = async (work: () => Promise<void>): Promise<void> => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await work();
    } catch (err: unknown) {
      log.error('planning: write failed', { error: err instanceof Error ? err.message : String(err) });
      setError(t('planning.errorSave'));
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const saveItem = (item: BoardItem, edit: PlanItemEdit): void => {
    const occurrence = occurrenceByKey.get(item.key);
    if (!occurrence) return;
    void run(async () => {
      const patch = {
        ...(edit.outcome ? outcomePatchOrThrow(edit.outcome) : {}),
        ...(edit.personId !== undefined ? { assignee_person_id: edit.personId } : {}),
        ...(edit.moveToDayKey ? (movePatch(occurrence, edit.moveToDayKey) ?? {}) : {}),
      };
      const summary = await applyToMany(getBrowserSupabase(), [occurrence], masters, () => patch);
      setOpenKey(null);
      await finish(summary, t('planning.saved'));
    });
  };

  const outcomePatchOrThrow = (outcome: Parameters<typeof outcomePatch>[0]) => {
    const patch = outcomePatch(outcome);
    if ('error' in patch) throw new Error('note too long');
    return patch;
  };

  const onDrop = (event: DragEvent<HTMLTableCellElement>, horseId: string, dayKey: string): void => {
    event.preventDefault();
    const key = event.dataTransfer.getData('text/plain');
    const occurrence = occurrenceByKey.get(key);
    if (!canEdit || !occurrence) return;
    const moved = movePatch(occurrence, dayKey);
    // The horse can only change on a one-off item (an override has no horse).
    const horseChange = !occurrence.recurring && occurrence.horse_id !== horseId ? { horse_id: horseId } : null;
    if (moved === null && horseChange === null) return;
    void run(async () => {
      const summary = await applyToMany(getBrowserSupabase(), [occurrence], masters, () => ({ ...moved, ...horseChange }));
      await finish(summary, t('planning.saved'));
    });
  };

  const submitQuickAdd = (draft: QuickAddDraft): void => {
    void run(async () => {
      const result = await quickAdd(getBrowserSupabase(), draft, { orgId, userId });
      if (!result.ok) {
        setError(t(`planning.problem.${result.problem}`));
        return;
      }
      setQuickAddTarget(null);
      setNotice(t('planning.added'));
      router.refresh();
    });
  };

  const openCell = (horseId: string, dayKey: string): void => {
    const horse = payload.horses.find((h) => h.id === horseId);
    setError(null);
    setQuickAddTarget({
      horseId,
      horseName: horse?.name ?? '',
      dayKey,
      timeZone: horseTimeZone(horseId, payload.horses, payload.locations, readerTimeZone),
      locationId: horse?.location_id ?? null,
    });
  };

  const toggle = <T,>(set: ReadonlySet<T>, value: T): Set<T> => {
    const next = new Set(set);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    return next;
  };

  const visibleHorseIds = new Set(board.rows.map((r) => r.horse.id));
  const weekEnd = payload.days[6]!;
  const openItem = openKey ? board.rows.flatMap((r) => r.cells.flat()).concat(board.stableWide.flat()).find((i) => i.key === openKey) ?? null : null;
  const selectionCount = selectedKeys.size + selectedHorses.size;
  const setFilter = <K extends keyof BoardFilters>(key: K, value: BoardFilters[K]): void => setFilters({ ...filters, [key]: value });

  const renderCell = (items: BoardItem[], cellKey: string) => {
    const open = expanded.has(cellKey);
    const shown = open ? items : items.slice(0, CELL_LIMIT);
    return (
      <div className="flex flex-wrap items-center gap-1">
        {shown.map((item) => (
          <BoardChip
            key={item.key}
            item={item}
            selected={selectedKeys.has(item.key)}
            draggable={canEdit}
            label={itemLabel(item)}
            onDragStart={(e) => e.dataTransfer.setData('text/plain', item.key)}
            onClick={(e) => {
              e.stopPropagation();
              if (canEdit && (e.metaKey || e.ctrlKey || e.shiftKey)) setSelectedKeys(toggle(selectedKeys, item.key));
              else {
                setError(null);
                setOpenKey(item.key);
              }
            }}
          />
        ))}
        {items.length > CELL_LIMIT && !open ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setExpanded(toggle(expanded, cellKey));
            }}
            className="tabular text-[11px] font-medium text-text-secondary hover:text-text-primary"
          >
            +{items.length - CELL_LIMIT}
          </button>
        ) : null}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link href={`/planning?week=${shiftAgenda('week', payload.weekStartKey, -1)}`} aria-label={t('agenda.previousWeek')} className="flex h-10 w-10 items-center justify-center rounded-md hover:bg-surface-muted">
            <ChevronLeft size={18} />
          </Link>
          <p className="text-[14px] font-medium text-text-primary">{formatDayRange(payload.weekStartKey, weekEnd)}</p>
          <Link href={`/planning?week=${shiftAgenda('week', payload.weekStartKey, 1)}`} aria-label={t('agenda.nextWeek')} className="flex h-10 w-10 items-center justify-center rounded-md hover:bg-surface-muted">
            <ChevronRight size={18} />
          </Link>
          {payload.todayKey < payload.weekStartKey || payload.todayKey > weekEnd ? (
            <Link href="/planning" className="rounded-md border border-line-strong px-2.5 py-1 text-[12px] font-medium text-text-secondary hover:bg-surface-muted">
              {t('agenda.thisWeek')}
            </Link>
          ) : null}
        </div>
        {canEdit ? (
          <Button
            size="sm"
            variant="secondary"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                const events = payload.events.filter((e) => e.horse_id === null || visibleHorseIds.has(e.horse_id));
                const result = await copyWeek(getBrowserSupabase(), events, payload.days, { orgId, userId });
                setNotice(
                  t('planning.copied')
                    .replace('{n}', String(result.copied))
                    .replace('{series}', String(result.skippedRecurring))
                    .replace('{cancelled}', String(result.skippedCancelled)),
                );
                router.refresh();
              })
            }
          >
            <Copy size={14} /> {t('planning.copyWeek')}
          </Button>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4" aria-label={t('planning.filters')}>
        <Select aria-label={t('planning.filterLocation')} value={filters.locationId ?? ''} onChange={(e) => setFilter('locationId', e.target.value || null)}>
          <option value="">{t('planning.allLocations')}</option>
          {payload.locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </Select>
        <Select aria-label={t('planning.filterPerson')} value={filters.personId ?? ''} onChange={(e) => setFilter('personId', e.target.value || null)}>
          <option value="">{t('planning.allPeople')}</option>
          {payload.people.filter((p) => p.active).map((p) => <option key={p.id} value={p.id}>{p.display_name}</option>)}
        </Select>
        <Select aria-label={t('planning.filterKind')} value={filters.activityKind ?? ''} onChange={(e) => setFilter('activityKind', (e.target.value || null) as ActivityKind | null)}>
          <option value="">{t('planning.allKinds')}</option>
          {ACTIVITY_KINDS.map((k) => <option key={k} value={k}>{t(`planning.kind.${k}`)}</option>)}
        </Select>
        <Select aria-label={t('planning.filterType')} value={filters.activityTypeId ?? ''} onChange={(e) => setFilter('activityTypeId', e.target.value || null)}>
          <option value="">{t('planning.allTypes')}</option>
          {payload.activityTypes.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </Select>
      </div>

      {notice ? <p role="status" className="rounded-md bg-surface-muted px-3 py-2 text-[13px] text-text-primary">{notice}</p> : null}
      {error && quickAddTarget === null && openKey === null ? <p role="alert" className="text-[13px] text-danger">{error}</p> : null}

      {canEdit && selectionCount > 0 ? (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-line bg-surface px-3 py-2" aria-label={t('planning.bulk')}>
          <span className="text-[13px] font-medium">{t('planning.selected').replace('{n}', String(selectionCount))}</span>
          <Select aria-label={t('planning.assignPerson')} className="h-9 w-48" value={bulkPerson} onChange={(e) => setBulkPerson(e.target.value)}>
            <option value="">{t('planning.nobody')}</option>
            {payload.people.filter((p) => p.active).map((p) => <option key={p.id} value={p.id}>{p.display_name}</option>)}
          </Select>
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => void run(async () => {
            const summary = await applyToMany(getBrowserSupabase(), bulkTargets(), masters, () => ({ assignee_person_id: bulkPerson || null }));
            await finish(summary, t('planning.bulkDone'));
          })}>{t('planning.assignPerson')}</Button>
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => void run(async () => {
            const summary = await applyToMany(getBrowserSupabase(), bulkTargets(), masters, () => outcomePatchOrThrow({ status: 'done' }));
            await finish(summary, t('planning.bulkDone'));
          })}>{t('planning.markDone')}</Button>
          <input type="date" aria-label={t('planning.moveTo')} value={bulkDay} onChange={(e) => setBulkDay(e.target.value)} className="h-9 rounded-md border border-line bg-surface px-2 text-[13px]" />
          <Button size="sm" variant="secondary" disabled={busy || bulkDay.length === 0} onClick={() => void run(async () => {
            const summary = await applyToMany(getBrowserSupabase(), bulkTargets(), masters, (o) => movePatch(o, bulkDay));
            await finish(summary, t('planning.bulkDone'));
          })}>{t('planning.move')}</Button>
          <Button size="sm" variant="ghost" onClick={() => { setSelectedKeys(new Set()); setSelectedHorses(new Set()); }}>{t('planning.clearSelection')}</Button>
        </div>
      ) : null}

      <div className="overflow-x-auto rounded-lg border border-line bg-surface">
        <table className="w-full min-w-[900px] border-collapse text-[13px]" data-testid="planning-board">
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 z-10 w-44 border-b border-line bg-surface px-3 py-2 text-left font-medium text-text-secondary">{t('planning.horse')}</th>
              {payload.days.map((day) => (
                <th key={day} scope="col" className={cn('border-b border-line px-2 py-2 text-left font-medium', day === payload.todayKey ? 'text-primary' : 'text-text-secondary')}>
                  {formatDayLabel(day)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {board.stableWide.some((cell) => cell.length > 0) ? (
              <tr>
                <th scope="row" className="sticky left-0 border-b border-line bg-surface px-3 py-2 text-left font-normal text-text-secondary">{t('planning.wholeStable')}</th>
                {board.stableWide.map((cell, i) => (
                  <td key={payload.days[i]} className="border-b border-line px-2 py-1.5 align-top">{renderCell(cell, `stable:${i}`)}</td>
                ))}
              </tr>
            ) : null}
            {board.rows.map((row) => (
              <tr key={row.horse.id}>
                <th scope="row" className="sticky left-0 border-b border-line bg-surface px-3 py-2 text-left font-medium text-text-primary">
                  <span className="flex items-center gap-2">
                    {canEdit ? (
                      <input
                        type="checkbox"
                        aria-label={`${t('planning.selectHorse')} ${row.horse.name}`}
                        checked={selectedHorses.has(row.horse.id)}
                        onChange={() => setSelectedHorses(toggle(selectedHorses, row.horse.id))}
                      />
                    ) : null}
                    <Link href={`/horses/${row.horse.id}`} className="hover:underline">{row.horse.name}</Link>
                  </span>
                </th>
                {row.cells.map((cell, i) => {
                  const day = payload.days[i]!;
                  return (
                    <td
                      key={day}
                      data-day={day}
                      className={cn('group border-b border-line px-2 py-1.5 align-top', canEdit && 'cursor-pointer hover:bg-surface-muted')}
                      onClick={canEdit ? () => openCell(row.horse.id, day) : undefined}
                      onDragOver={canEdit ? (e) => e.preventDefault() : undefined}
                      onDrop={canEdit ? (e) => onDrop(e, row.horse.id, day) : undefined}
                    >
                      {cell.length > 0 ? renderCell(cell, `${row.horse.id}:${i}`) : canEdit ? (
                        <span aria-label={`${t('planning.addIn')} ${row.horse.name} ${day}`} role="button" className="invisible text-text-tertiary group-hover:visible"><Plus size={14} /></span>
                      ) : null}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        {board.rows.length === 0 ? <p className="px-4 py-6 text-[13px] text-text-secondary">{t('planning.noRows')}</p> : null}
      </div>
      <p className="text-[12px] text-text-tertiary">{t('planning.legend')} · {t('planning.itemCount').replace('{n}', String(board.itemCount))}</p>

      <QuickAddDialog
        key={quickAddTarget ? `${quickAddTarget.horseId}:${quickAddTarget.dayKey}` : 'none'}
        target={quickAddTarget}
        people={payload.people}
        activityTypes={payload.activityTypes}
        busy={busy}
        error={error}
        onClose={() => setQuickAddTarget(null)}
        onSubmit={submitQuickAdd}
      />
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
        onSave={(edit) => openItem && saveItem(openItem, edit)}
      />
    </div>
  );
}

/** "Mon 4" — compact day header. */
function formatDayLabel(dayKey: string): string {
  const d = new Date(`${dayKey}T12:00:00Z`);
  return `${d.toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' })} ${d.getUTCDate()}`;
}
