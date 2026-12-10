/**
 * MIRRORED FROM THE MOBILE REPO — do not edit here.
 * Vendored from the mobile repo, commit f845dac, do not edit here.
 *
 * Source: horsepowr/src/constants/vaccination.ts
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
 * How long a vaccination stays valid, per health-record kind.
 *
 * Data, not logic: the importer and the health form both derive `valid_until`
 * from this table (via services/health/vaccinationValidity), so a rule change
 * is a one-line edit here — or, later, an org setting that overrides it.
 *
 * TODO(vet): confirm both intervals with Lips's vet before go-live.
 *   - Influenza: 6 months — the FEI rule for competing horses (booster within
 *     6 months + 21 days; we use the stricter 6 months).
 *   - EHV-1/4: no default — vets differ (6 or 12 months). Left empty until the
 *     org sets it, so no expiry (and no reminder) is invented.
 */

import type { HealthRecordKind } from '@/types/health';

export interface ValidityInterval {
  months: number;
}

export type VaccinationValidity = Partial<Record<HealthRecordKind, ValidityInterval | null>>;

export const DEFAULT_VACCINATION_VALIDITY: Readonly<VaccinationValidity> = {
  vaccination_influenza: { months: 6 },
  vaccination_ehv: null,
};
