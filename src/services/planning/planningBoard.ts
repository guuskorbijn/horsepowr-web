/**
 * MIRRORED FROM THE MOBILE REPO — do not edit here.
 * Vendored from the mobile repo, commit f845dac, do not edit here.
 *
 * Source: horsepowr/src/services/planning/planningBoard.ts
 *
 * CLAUDE.md forbids importing the RN repo as a build dependency, and Vercel
 * builds this repo alone, so shared domain logic is copied rather than linked.
 * The copy is deliberate and checked: `npm run check:mirror` fails when this
 * file and its source have drifted, so the duplication is visible instead of
 * silent. Fix a bug in the mobile repo and re-run the mirror; never patch here.
 *
 * These modules are PURE on purpose — that is what makes them safe to mirror.
 * Anything touching Supabase, storage or React stays on its own side.
 */

/**
 * PURE: the planning board — horses × the 7 days of a week, each cell the
 * agenda items of that horse on that day, with the person's initials and the
 * activity type's label/colour.
 *
 * Built from ONE range read of the local mirror (calendarService.getAgenda),
 * never a fetch per cell, so 40+ horses × 7 days is a single pass.
 */

import type { CalendarEventStatus, CalendarEventType, EventOccurrence, NotDoneReason } from '@/types/calendar';
import type { ActivityKind, ActivityType, Person } from '@/types/people';
import { addCivilDays, civilDayKey, parseCivilDayKey } from '@/services/time/civilDate';
import { utcToZonedCivil, zonedCivilToUtcIso } from '@/services/time/timezone';

export interface BoardFilters {
  locationId: string | null;
  personId: string | null;
  activityKind: ActivityKind | null;
  activityTypeId: string | null;
}

export const EMPTY_BOARD_FILTERS: Readonly<BoardFilters> = {
  locationId: null,
  personId: null,
  activityKind: null,
  activityTypeId: null,
};

export interface BoardHorse {
  id: string;
  name: string;
  location_id: string | null;
}

export interface BoardItem {
  /** Occurrence key: stable for lists and navigation. */
  key: string;
  eventId: string;
  originalStart: string | null;
  recurring: boolean;
  horseId: string | null;
  dayKey: string;
  title: string;
  /** Activity type name, or null when the item has none (falls back to `type`). */
  activityLabel: string | null;
  activityTypeId: string | null;
  kind: ActivityKind;
  type: CalendarEventType;
  /** '#RRGGBB' from the activity type, or null (the UI uses the type colour). */
  colour: string | null;
  personId: string | null;
  initials: string | null;
  status: CalendarEventStatus;
  notDoneReason: NotDoneReason | null;
  startsAt: string;
  allDay: boolean;
  timeZone: string;
}

export interface BoardRow {
  horse: BoardHorse;
  /** One list per day of `days`, same order. */
  cells: BoardItem[][];
}

export interface PlanningBoard {
  /** The 7 civil day keys (YYYY-MM-DD) of the week, Monday first. */
  days: string[];
  rows: BoardRow[];
  /** Items without a horse (farrier visit for the whole yard), per day. */
  stableWide: BoardItem[][];
  /** How many items matched the filters. */
  itemCount: number;
}

/** The event type's family, for items without an org activity type. */
export function kindForEventType(type: CalendarEventType): ActivityKind {
  switch (type) {
    case 'training':
      return 'training';
    case 'competition':
      return 'competition';
    case 'vet':
    case 'farrier':
    case 'physio':
      return 'health';
    default:
      return 'other';
  }
}

/** The 7 day keys from a Monday day key. */
export function weekDays(weekStartKey: string): string[] {
  const start = parseCivilDayKey(weekStartKey);
  if (!start) throw new Error(`invalid week start: ${weekStartKey}`);
  return Array.from({ length: 7 }, (_, i) => civilDayKey(addCivilDays(start, i)));
}

/**
 * The UTC window to read for a week. Padded a day on both sides: items are
 * placed on the day of THEIR OWN zone (a China horse's Monday starts on Sunday
 * evening in Breda), so the read must be wider than the device's week.
 */
export function weekReadRange(weekStartKey: string, timeZone: string): { rangeStartUtc: string; rangeEndUtc: string } {
  const start = parseCivilDayKey(weekStartKey);
  if (!start) throw new Error(`invalid week start: ${weekStartKey}`);
  return {
    rangeStartUtc: zonedCivilToUtcIso(addCivilDays(start, -1), timeZone),
    rangeEndUtc: zonedCivilToUtcIso(addCivilDays(start, 8), timeZone),
  };
}

/** The UTC window for one day, padded a day on both sides like the week read. */
export function dayReadRange(dayKey: string, timeZone: string): { rangeStartUtc: string; rangeEndUtc: string } {
  const day = parseCivilDayKey(dayKey);
  if (!day) throw new Error(`invalid day: ${dayKey}`);
  return {
    rangeStartUtc: zonedCivilToUtcIso(addCivilDays(day, -1), timeZone),
    rangeEndUtc: zonedCivilToUtcIso(addCivilDays(day, 2), timeZone),
  };
}

export interface BuildBoardInput {
  weekStartKey: string;
  occurrences: readonly EventOccurrence[];
  horses: readonly BoardHorse[];
  people: readonly Person[];
  activityTypes: readonly ActivityType[];
  filters: BoardFilters;
}

export function buildPlanningBoard(input: BuildBoardInput): PlanningBoard {
  const days = weekDays(input.weekStartKey);
  const dayIndex = new Map(days.map((d, i) => [d, i]));
  const people = new Map(input.people.map((p) => [p.id, p]));
  const types = new Map(input.activityTypes.map((t) => [t.id, t]));
  const { filters } = input;

  const horses = input.horses.filter(
    (h) => filters.locationId === null || h.location_id === filters.locationId,
  );
  const horseIds = new Set(horses.map((h) => h.id));
  const byHorse = new Map<string, BoardItem[][]>(horses.map((h) => [h.id, days.map(() => [])]));
  const stableWide: BoardItem[][] = days.map(() => []);
  let itemCount = 0;

  for (const o of input.occurrences) {
    const dayKey = civilDayKey(utcToZonedCivil(o.starts_at, o.timezone));
    const index = dayIndex.get(dayKey);
    if (index === undefined) continue;
    const activity = o.activity_type_id ? types.get(o.activity_type_id) : undefined;
    const kind = activity?.kind ?? kindForEventType(o.type);
    if (filters.activityKind !== null && kind !== filters.activityKind) continue;
    if (filters.activityTypeId !== null && o.activity_type_id !== filters.activityTypeId) continue;
    const personId = o.assignee_person_id ?? null;
    if (filters.personId !== null && personId !== filters.personId) continue;

    const item: BoardItem = {
      key: o.key,
      eventId: o.event_id,
      originalStart: o.original_start,
      recurring: o.recurring,
      horseId: o.horse_id,
      dayKey,
      title: o.title,
      activityLabel: activity?.name ?? null,
      activityTypeId: o.activity_type_id ?? null,
      kind,
      type: o.type,
      colour: activity?.colour ?? null,
      personId,
      initials: personId ? (people.get(personId)?.initials ?? null) : null,
      status: o.status,
      notDoneReason: o.not_done_reason ?? null,
      startsAt: o.starts_at,
      allDay: o.all_day,
      timeZone: o.timezone,
    };

    if (o.horse_id === null) {
      stableWide[index]!.push(item);
      itemCount += 1;
    } else if (horseIds.has(o.horse_id)) {
      byHorse.get(o.horse_id)![index]!.push(item);
      itemCount += 1;
    }
  }

  const byTime = (a: BoardItem, b: BoardItem): number =>
    Number(b.allDay) - Number(a.allDay) || a.startsAt.localeCompare(b.startsAt) || a.title.localeCompare(b.title);
  const rows = horses
    .map((horse) => ({ horse, cells: byHorse.get(horse.id)!.map((cell) => [...cell].sort(byTime)) }))
    // A person filter answers "where is this rider this week": hide empty rows.
    .filter((row) => filters.personId === null || row.cells.some((cell) => cell.length > 0))
    .sort((a, b) => a.horse.name.localeCompare(b.horse.name));

  return { days, rows, stableWide: stableWide.map((cell) => [...cell].sort(byTime)), itemCount };
}
