/**
 * MIRRORED FROM THE MOBILE REPO — do not edit here.
 * Vendored from the mobile repo, commit f845dac, do not edit here.
 *
 * Source: horsepowr/src/services/planning/myDay.ts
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
 * PURE: "My day" — what the signed-in person rides or handles today.
 *
 * A person is "me" through either link: an item assigned to my account
 * (`assignee_id`), or to the `people` row linked to my account
 * (`people.profile_id`, how a rider/groom gets an account later).
 */

import type { EventOccurrence } from '@/types/calendar';
import type { Person } from '@/types/people';
import { civilDayKey } from '@/services/time/civilDate';
import { utcToZonedCivil } from '@/services/time/timezone';

export interface Me {
  profileId: string;
  personId: string | null;
}

export function findMyPerson(people: readonly Person[], profileId: string): Person | null {
  return people.find((p) => p.profile_id === profileId) ?? null;
}

export function isMine(o: Pick<EventOccurrence, 'assignee_id' | 'assignee_person_id'>, me: Me): boolean {
  return o.assignee_id === me.profileId || (me.personId !== null && o.assignee_person_id === me.personId);
}

export interface MyDay {
  items: EventOccurrence[];
  done: number;
  open: number;
}

/** My items on `dayKey` (each placed on the day of its own zone), cancelled left out. */
export function buildMyDay(occurrences: readonly EventOccurrence[], me: Me, dayKey: string): MyDay {
  const items = occurrences
    .filter((o) => o.status !== 'cancelled' && isMine(o, me))
    .filter((o) => civilDayKey(utcToZonedCivil(o.starts_at, o.timezone)) === dayKey)
    .sort((a, b) => Number(b.all_day) - Number(a.all_day) || a.starts_at.localeCompare(b.starts_at));
  const done = items.filter((o) => o.status === 'done').length;
  const open = items.filter((o) => o.status === 'planned').length;
  return { items, done, open };
}
