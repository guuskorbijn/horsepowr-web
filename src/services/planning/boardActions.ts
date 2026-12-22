/**
 * PURE planning-board decisions for the web: what a click on the board writes.
 * The writes themselves go through `planningWrites` → `planningRepository`.
 *
 * Mirrors the app's planningActions: a recurring occurrence is changed through
 * an override (the series stays as it is), a one-off item is changed itself.
 */

import type { CalendarEvent, CalendarEventType, EventOccurrence, NotDoneReason } from '@/types/calendar';
import type { ActivityKind, ActivityType } from '@/types/people';
import type { PlanItemInsert, PlanPatch } from '@/data/planningRepository';
import { moveOccurrenceToDay } from '@/services/calendar/rescheduleService';
import { parseCivilDayKey } from '@/services/time/civilDate';
import { zonedCivilToUtcIso } from '@/services/time/timezone';
import type { CreateEventInput } from '@/services/calendar/createEventInput';

export const NOT_DONE_NOTE_MAX = 500;
/** Default length of a timed quick-add item, same as the app's form. */
export const QUICK_ADD_DURATION_MIN = 45;

export type Outcome =
  | { status: 'done' }
  | { status: 'planned' }
  | { status: 'not_done'; reason: NotDoneReason | null; note: string | null };

export type WriteTarget =
  | { kind: 'event'; eventId: string; expectedUpdatedAt: string }
  | { kind: 'occurrence'; eventId: string; originalStart: string };

/** Where a change to this occurrence must be written. */
export function writeTargetFor(
  occurrence: Pick<EventOccurrence, 'event_id' | 'original_start' | 'recurring'>,
  masterUpdatedAt: string,
): WriteTarget {
  if (occurrence.recurring && occurrence.original_start !== null) {
    return { kind: 'occurrence', eventId: occurrence.event_id, originalStart: occurrence.original_start };
  }
  return { kind: 'event', eventId: occurrence.event_id, expectedUpdatedAt: masterUpdatedAt };
}

/**
 * The status columns for an outcome. The reason and note only survive with
 * status not_done (a DB check), so every other outcome clears them.
 */
export function outcomePatch(outcome: Outcome): PlanPatch | { error: 'note_too_long' } {
  if (outcome.status !== 'not_done') {
    return { status: outcome.status, not_done_reason: null, not_done_note: null };
  }
  const note = outcome.note?.trim() ?? '';
  if (note.length > NOT_DONE_NOTE_MAX) return { error: 'note_too_long' };
  return { status: 'not_done', not_done_reason: outcome.reason, not_done_note: note.length > 0 ? note : null };
}

/**
 * New times for an item dragged to another day, keeping its wall-clock time
 * in ITS OWN zone (the board's day columns are in each item's zone). Null when
 * nothing changes.
 */
export function movePatch(
  occurrence: Pick<EventOccurrence, 'starts_at' | 'ends_at' | 'timezone'>,
  targetDayKey: string,
): PlanPatch | null {
  const moved = moveOccurrenceToDay({
    startsAt: occurrence.starts_at,
    endsAt: occurrence.ends_at,
    timeZone: occurrence.timezone,
    readerTimeZone: occurrence.timezone,
    targetDayKey,
  });
  return moved === null ? null : { starts_at: moved.startsAt, ends_at: moved.endsAt };
}

/** The fixed event type behind an org activity type's kind. */
export function eventTypeForKind(kind: ActivityKind): CalendarEventType {
  if (kind === 'training') return 'training';
  if (kind === 'competition') return 'competition';
  return 'other';
}

export interface QuickAddDraft {
  horseId: string;
  dayKey: string;
  /** 'HH:MM', or null for an all-day item. */
  time: string | null;
  activityType: ActivityType | null;
  personId: string | null;
  title: string;
  /** The horse's location zone (services/calendar/defaultTimeZone). */
  timeZone: string;
  locationId: string | null;
}

export type QuickAddResult = { ok: true; item: PlanItemInsert } | { ok: false; problem: 'title' | 'day' | 'time' };

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function quickAddItem(draft: QuickAddDraft): QuickAddResult {
  const title = (draft.title.trim() || draft.activityType?.name || '').trim();
  if (title.length === 0) return { ok: false, problem: 'title' };
  const day = parseCivilDayKey(draft.dayKey);
  if (!day) return { ok: false, problem: 'day' };
  let hour = 0;
  let minute = 0;
  if (draft.time !== null) {
    const match = TIME.exec(draft.time);
    if (!match) return { ok: false, problem: 'time' };
    hour = Number(match[1]);
    minute = Number(match[2]);
  }
  const startsAt = zonedCivilToUtcIso({ ...day, hour, minute, second: 0 }, draft.timeZone);
  const endsAt =
    draft.time === null ? null : new Date(Date.parse(startsAt) + QUICK_ADD_DURATION_MIN * 60_000).toISOString();
  return {
    ok: true,
    item: {
      type: draft.activityType ? eventTypeForKind(draft.activityType.kind) : 'training',
      title,
      notes: null,
      starts_at: startsAt,
      ends_at: endsAt,
      all_day: draft.time === null,
      timezone: draft.timeZone,
      horse_id: draft.horseId,
      location_id: draft.locationId,
      assignee_id: null,
      assignee_person_id: draft.personId,
      activity_type_id: draft.activityType?.id ?? null,
      training_type: null,
      targets: null,
    },
  };
}

/** A week-copy create (mirrored planWeekCopy) as a row to insert. */
export function insertFromCreate(input: CreateEventInput): PlanItemInsert {
  return {
    type: input.type,
    title: input.title,
    notes: input.notes ?? null,
    starts_at: input.startsAt,
    ends_at: input.endsAt ?? null,
    all_day: input.allDay ?? false,
    timezone: input.timeZone,
    horse_id: input.horseId ?? null,
    location_id: input.locationId ?? null,
    assignee_id: input.assigneeId ?? null,
    assignee_person_id: input.assigneePersonId ?? null,
    activity_type_id: input.activityTypeId ?? null,
    training_type: input.trainingType ?? null,
    targets: input.targets ?? null,
  };
}

/** Occurrences a bulk "assign person" touches: the horses' non-cancelled items. */
export function bulkAssignTargets<T extends Pick<EventOccurrence, 'horse_id' | 'status'>>(
  occurrences: readonly T[],
  horseIds: ReadonlySet<string>,
): T[] {
  return occurrences.filter((o) => o.horse_id !== null && horseIds.has(o.horse_id) && o.status !== 'cancelled');
}

/** Masters for the week copy: one-off events (the mirrored planner filters the rest). */
export function mastersById(events: readonly CalendarEvent[]): Map<string, CalendarEvent> {
  return new Map(events.map((e) => [e.id, e]));
}
