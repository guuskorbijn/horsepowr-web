/**
 * Planning-board writes: the pure decisions of `boardActions` applied through
 * `planningRepository`. Online-only; the caller refetches afterwards.
 */

import type { Supa } from '@/lib/supabase/types';
import type { CalendarEvent, EventOccurrence } from '@/types/calendar';
import {
  getEventEditor,
  insertPlanItems,
  patchEventGuarded,
  patchOccurrence,
  type PlanPatch,
} from '@/data/planningRepository';
import { insertFromCreate, quickAddItem, writeTargetFor, type QuickAddDraft } from './boardActions';
import { planWeekCopy } from './weekCopy';

export type BoardOccurrence = Pick<
  EventOccurrence,
  'event_id' | 'original_start' | 'recurring' | 'horse_id' | 'status' | 'starts_at' | 'ends_at' | 'timezone'
>;

export interface WriteSummary {
  written: number;
  /** Event ids another editor changed in between: nothing was written there. */
  conflicts: string[];
}

/** Applies one patch to one occurrence (override for a series, guarded update otherwise). */
export async function applyPatch(
  supa: Supa,
  occurrence: BoardOccurrence,
  master: Pick<CalendarEvent, 'updated_at'>,
  patch: PlanPatch,
): Promise<'ok' | 'conflict'> {
  const target = writeTargetFor(occurrence, master.updated_at);
  if (target.kind === 'occurrence') {
    const { horse_id: _horse, ...rest } = patch;
    void _horse;
    await patchOccurrence(supa, target.eventId, target.originalStart, rest);
    return 'ok';
  }
  return patchEventGuarded(supa, target.eventId, patch, target.expectedUpdatedAt);
}

/** Applies a patch per occurrence, sequentially, collecting conflicts. */
export async function applyToMany(
  supa: Supa,
  occurrences: readonly BoardOccurrence[],
  masters: ReadonlyMap<string, Pick<CalendarEvent, 'updated_at'>>,
  patchFor: (o: BoardOccurrence) => PlanPatch | null,
): Promise<WriteSummary> {
  const summary: WriteSummary = { written: 0, conflicts: [] };
  // A one-off event is written once even if two of its "occurrences" were picked.
  const seenEvents = new Set<string>();
  for (const o of occurrences) {
    const patch = patchFor(o);
    const master = masters.get(o.event_id);
    if (patch === null || master === undefined) continue;
    if (!o.recurring) {
      if (seenEvents.has(o.event_id)) continue;
      seenEvents.add(o.event_id);
    }
    const result = await applyPatch(supa, o, master, patch);
    if (result === 'ok') summary.written += 1;
    else summary.conflicts.push(o.event_id);
  }
  return summary;
}

/** Who changed a conflicting event (profile id), for the notice. */
export function editorOf(supa: Supa, eventId: string): Promise<string | null> {
  return getEventEditor(supa, eventId);
}

export async function quickAdd(
  supa: Supa,
  draft: QuickAddDraft,
  ctx: { orgId: string; userId: string },
): Promise<{ ok: true } | { ok: false; problem: 'title' | 'day' | 'time' }> {
  const result = quickAddItem(draft);
  if (!result.ok) return result;
  await insertPlanItems(supa, [result.item], ctx);
  return { ok: true };
}

export interface CopyWeekSummary {
  copied: number;
  skippedRecurring: number;
  skippedCancelled: number;
}

/** Copies a week's one-off items to the next week (mirrored planWeekCopy). */
export async function copyWeek(
  supa: Supa,
  events: readonly CalendarEvent[],
  weekDayKeys: readonly string[],
  ctx: { orgId: string; userId: string },
): Promise<CopyWeekSummary> {
  const plan = planWeekCopy(events, weekDayKeys);
  const copied = await insertPlanItems(supa, plan.creates.map(insertFromCreate), ctx);
  return { copied, skippedRecurring: plan.skippedRecurring, skippedCancelled: plan.skippedCancelled };
}
