/**
 * MIRRORED FROM THE MOBILE REPO — do not edit here.
 * Vendored from the mobile repo, commit 2b54c69, do not edit here.
 *
 * Source: horsepowr/src/types/horse.ts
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

import type { HorseGaitOverride } from './gait';

export type Discipline = 'dressage' | 'jumping' | 'eventing' | 'endurance' | 'other';

/** Constrained vocabulary for horses.sex (see 20260715000000_horse_richer_data.sql). */
export type HorseSex = 'mare' | 'gelding' | 'stallion';

export const HORSE_SEXES: HorseSex[] = ['mare', 'gelding', 'stallion'];

export interface Horse {
  id: string;
  org_id: string;
  name: string;
  discipline: Discipline | null;
  photo_url: string | null;
  active: boolean;
  /**
   * Set when archived (stopped training for good; implies !active). Inactive
   * without archivedAt = temporarily out of work (rehab). Optional for horses
   * cached before 20261223000000. See services/horse/horseVisibility.ts.
   */
  archivedAt?: string | null;
  location_id: string | null;
  maxHr: number;
  // Richer data model (Block C). All nullable — age is DERIVED from dateOfBirth
  // in the UI (src/utils/age.ts), never stored.
  dateOfBirth: string | null; // ISO date (YYYY-MM-DD)
  sex: HorseSex | null;
  breed: string | null;
  level: string | null;
  heightCm: number | null;
  weightKg: number | null;
  chipNumber: string | null; // identifying data under GDPR/AVG
  created_at: string;
  /**
   * Per-horse override of the walk/trot gait speed boundaries. Null when the
   * horse uses the discipline/global default outright — see
   * constants/gait.ts's resolveGaitThresholds for how this layers.
   */
  gaitThresholds: HorseGaitOverride | null;
  // Master data (20261209000005). Optional because cached horses written
  // before this release lack them; all nullable. Identifying data under GDPR.
  registeredName?: string | null;
  feiId?: string | null;
  colour?: string | null;
  studbook?: string | null;
  studbookNumber?: string | null;
  ueln?: string | null;
  sire?: string | null;
  dam?: string | null;
  damSire?: string | null;
}

/** The master-data fields, as one editable group. */
export type HorseMasterData = Pick<
  Horse,
  | 'registeredName'
  | 'feiId'
  | 'colour'
  | 'studbook'
  | 'studbookNumber'
  | 'ueln'
  | 'sire'
  | 'dam'
  | 'damSire'
>;
