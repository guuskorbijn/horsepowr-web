import type { Supa } from '@/lib/supabase/types';
import { listEventsInWindow, listOverrides } from '@/data/calendarRepository';
import { listHorses } from '@/data/horseRepository';
import { listLocations } from '@/data/orgRepository';
import { listOrgProfiles } from '@/data/profileRepository';
import { listActivityTypes, listPeople } from '@/data/planningRepository';
import { queryOccurrences } from '@/services/calendar/occurrenceQuery';
import { civilDayKey, parseCivilDayKey, startOfCivilWeek } from '@/services/time/civilDate';
import { utcToZonedCivil } from '@/services/time/timezone';
import { log } from '@/lib/log';
import { listStableNotes } from '@/data/stableNoteRepository';
import type { StableNoteRow } from '@/types/db';
import { weekDays, weekReadRange, type BoardHorse } from './planningBoard';
import type { CalendarEvent, EventOccurrence } from '@/types/calendar';
import type { ActivityType, Person } from '@/types/people';

/** Everything the planning board and rider board show for one week. */
export interface PlanningPayload {
  weekStartKey: string;
  days: string[];
  todayKey: string;
  horses: BoardHorse[];
  locations: Array<{ id: string; name: string; timezone: string | null }>;
  people: Person[];
  activityTypes: ActivityType[];
  occurrences: EventOccurrence[];
  /** Masters of the week's items: `updated_at` for guarded writes, one-offs for week copy. */
  events: CalendarEvent[];
  /** profile id → display name, for conflict notices and account assignees. */
  profileNames: Record<string, string>;
  /** F25: the week's live day notes + its week note; null when unavailable. */
  stableNotes: StableNoteRow[] | null;
}

/** The Monday of the week containing `dayKey` (or today) in `readerTimeZone`. */
export function resolveWeekStart(dayKey: string | null, readerTimeZone: string, nowIso: string): string {
  const parsed = dayKey ? parseCivilDayKey(dayKey) : null;
  const anchor = parsed ?? utcToZonedCivil(nowIso, readerTimeZone);
  return civilDayKey(startOfCivilWeek(anchor, 1));
}

/**
 * ONE range read per week (events + their overrides), expanded with the
 * mirrored occurrence query; never a fetch per cell.
 */
export async function loadPlanningWeek(
  supa: Supa,
  request: { orgId: string; weekDayKey: string | null; readerTimeZone: string; nowIso: string },
): Promise<PlanningPayload> {
  const weekStartKey = resolveWeekStart(request.weekDayKey, request.readerTimeZone, request.nowIso);
  const range = weekReadRange(weekStartKey, request.readerTimeZone);

  const [events, horses, locations, people, activityTypes, profiles] = await Promise.all([
    listEventsInWindow(supa, { orgId: request.orgId, startUtc: range.rangeStartUtc, endUtc: range.rangeEndUtc }),
    listHorses(supa, request.orgId, { activeOnly: true }),
    listLocations(supa, request.orgId),
    listPeople(supa, request.orgId),
    listActivityTypes(supa, request.orgId),
    listOrgProfiles(supa, request.orgId),
  ]);
  const days = weekDays(weekStartKey);
  const [overrides, stableNotes] = await Promise.all([
    listOverrides(supa, events.map((e) => e.id)),
    // A note is an extra: the board never fails because notes cannot load.
    listStableNotes(supa, request.orgId, weekStartKey, days[6]!).catch((err: unknown) => {
      log.error('planning: stable notes unavailable', { error: err instanceof Error ? err.message : String(err) });
      return null;
    }),
  ]);
  const expanded = queryOccurrences(events, overrides, { ...range, includeCancelled: true });
  if (expanded.truncatedEventIds.length > 0 || expanded.unparseableRuleEventIds.length > 0) {
    log.warn('planning: some series could not be fully expanded', {
      truncated: expanded.truncatedEventIds,
      unparseable: expanded.unparseableRuleEventIds,
    });
  }

  return {
    weekStartKey,
    days,
    todayKey: civilDayKey(utcToZonedCivil(request.nowIso, request.readerTimeZone)),
    horses: horses.map((h) => ({ id: h.id, name: h.name, location_id: h.location_id })),
    locations: locations.map((l) => ({ id: l.id, name: l.name, timezone: l.timezone ?? null })),
    people,
    activityTypes,
    occurrences: expanded.occurrences,
    events,
    profileNames: Object.fromEntries(profiles.map((p) => [p.id, p.name ?? p.email ?? ''])),
    stableNotes,
  };
}
