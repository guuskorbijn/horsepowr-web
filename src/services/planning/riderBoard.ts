/**
 * PURE: the rider board — per person, what they ride or handle this week.
 * "Mine" uses the mirrored myDay rule: an item assigned to the person's
 * `people` row, or to the app account linked through `people.profile_id`.
 */

import type { EventOccurrence } from '@/types/calendar';
import type { Person } from '@/types/people';
import { civilDayKey } from '@/services/time/civilDate';
import { utcToZonedCivil } from '@/services/time/timezone';
import { isMine, type Me } from './myDay';

export function meOf(person: Pick<Person, 'id' | 'profile_id'>): Me {
  // No account: '' never equals an assignee_id, so only the person link counts.
  return { profileId: person.profile_id ?? '', personId: person.id };
}

const dayOf = (o: Pick<EventOccurrence, 'starts_at' | 'timezone'>): string =>
  civilDayKey(utcToZonedCivil(o.starts_at, o.timezone));

export interface PersonCounts {
  person: Person;
  today: number;
  week: number;
}

/** Active people with their item counts today and this week (cancelled left out). */
export function peopleCounts(
  occurrences: readonly EventOccurrence[],
  people: readonly Person[],
  days: readonly string[],
  todayKey: string,
): PersonCounts[] {
  const inWeek = new Set(days);
  return people
    .filter((p) => p.active)
    .map((person) => {
      const me = meOf(person);
      let today = 0;
      let week = 0;
      for (const o of occurrences) {
        if (o.status === 'cancelled' || !isMine(o, me)) continue;
        const day = dayOf(o);
        if (!inWeek.has(day)) continue;
        week += 1;
        if (day === todayKey) today += 1;
      }
      return { person, today, week };
    })
    .sort((a, b) => a.person.display_name.localeCompare(b.person.display_name));
}

/** The keys of one person's items this week, per day (cancelled left out), by time. */
export function personWeekKeys(
  occurrences: readonly EventOccurrence[],
  person: Pick<Person, 'id' | 'profile_id'>,
  days: readonly string[],
): string[][] {
  const me = meOf(person);
  const index = new Map(days.map((d, i) => [d, i]));
  const out: EventOccurrence[][] = days.map(() => []);
  for (const o of occurrences) {
    if (o.status === 'cancelled' || !isMine(o, me)) continue;
    const i = index.get(dayOf(o));
    if (i !== undefined) out[i]!.push(o);
  }
  return out.map((list) =>
    list
      .sort((a, b) => Number(b.all_day) - Number(a.all_day) || a.starts_at.localeCompare(b.starts_at))
      .map((o) => o.key),
  );
}
