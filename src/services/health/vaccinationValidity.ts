/**
 * MIRRORED FROM THE MOBILE REPO — do not edit here.
 * Vendored from the mobile repo, commit f845dac, do not edit here.
 *
 * Source: horsepowr/src/services/health/vaccinationValidity.ts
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

import { DEFAULT_VACCINATION_VALIDITY, type VaccinationValidity } from '@/constants/vaccination';
import { addCivilMonths, civilDayKey, parseCivilDayKey } from '@/services/time/civilDate';
import type { HealthRecordKind } from '@/types/health';

/**
 * PURE: the expiry of a vaccination given on `occurredOn` (YYYY-MM-DD), or
 * null when the kind has no interval (yet). `overrides` is where an org
 * setting plugs in; it wins over the defaults, including an explicit null.
 */
export function deriveValidUntil(
  kind: HealthRecordKind,
  occurredOn: string,
  overrides: VaccinationValidity = {},
): string | null {
  const interval = kind in overrides ? overrides[kind] : DEFAULT_VACCINATION_VALIDITY[kind];
  if (!interval) return null;
  const day = parseCivilDayKey(occurredOn);
  if (!day) return null;
  return civilDayKey(addCivilMonths(day, interval.months));
}
