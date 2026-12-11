/**
 * MIRRORED FROM THE MOBILE REPO — do not edit here.
 * Vendored from the mobile repo, commit f845dac, do not edit here.
 *
 * Source: horsepowr/src/services/calendar/defaultTimeZone.ts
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
 * PURE: which zone a NEW agenda item is written in.
 *
 * The horse's yard, not the planner's phone: a Breda trainer planning a Mexico
 * horse means 09:00 in Mexico. Falls back to `fallback` (the device zone) when
 * there is no horse, the horse has no location, or the location has no zone
 * (a server that predates locations.timezone). Existing items never pass
 * through here — they keep the zone they were written in.
 */

import type { Horse } from '@/types/horse';
import type { Location } from '@/types/location';
import { isValidTimeZone } from '@/services/time/timezone';

export function horseTimeZone(
  horseId: string | null,
  horses: readonly Pick<Horse, 'id' | 'location_id'>[],
  locations: readonly Pick<Location, 'id' | 'timezone'>[],
  fallback: string,
): string {
  if (horseId === null) return fallback;
  const locationId = horses.find((h) => h.id === horseId)?.location_id ?? null;
  if (locationId === null) return fallback;
  const zone = locations.find((l) => l.id === locationId)?.timezone ?? null;
  return zone !== null && isValidTimeZone(zone) ? zone : fallback;
}
