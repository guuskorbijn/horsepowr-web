/**
 * MIRRORED FROM THE MOBILE REPO — do not edit here.
 * Vendored from the mobile repo, commit f845dac, do not edit here.
 *
 * Source: horsepowr/src/types/gait.ts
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
 * Gait — the four natural horse gaits HorsePowr surfaces, plus the segment
 * shape produced by the gait classifier.
 *
 * IMPORTANT: gait here is ESTIMATED from GPS speed, not measured by an IMU /
 * accelerometer. It is presented to the user as an estimate (the same honesty
 * stance as the GPS-altitude gradient). A future IMU-based classifier can
 * replace the speed-band one without changing this contract.
 *
 * Gallop is intentionally folded into Canter for v1: consumer GPS cannot
 * reliably separate canter from gallop, and the customer's analysis works at
 * walk/trot/canter granularity.
 */

export type Gait = 'inactive' | 'walk' | 'trot' | 'canter';

/** Stable ordering for display (slowest → fastest). */
export const GAIT_ORDER: readonly Gait[] = ['inactive', 'walk', 'trot', 'canter'];

/**
 * A contiguous run of one estimated gait over the session timeline.
 *
 * `startTs` / `endTs` are millisecond offsets from session start (the same
 * clock the chart series use, so segments overlay the charts directly).
 * Segments produced by a classifier are contiguous and non-overlapping:
 * each segment's `endTs` equals the next segment's `startTs`.
 *
 * This is a DERIVED artifact — never a column on raw `measurements` rows.
 */
export interface GaitSegment {
  gait: Gait;
  /** Inclusive start offset from session start, in ms. */
  startTs: number;
  /** Exclusive end offset from session start, in ms. */
  endTs: number;
}

/**
 * Per-horse override of the walk/trot speed boundaries (m/s), layered on top
 * of the discipline-level default in constants/gait.ts. Partial and both
 * fields optional so a horse can override just one boundary and inherit the
 * other from the discipline/global default.
 *
 * Deliberately narrow: hysteresis and the inactive boundary are classifier
 * tuning, not something a trainer should need to reason about per horse, so
 * they are not exposed here.
 *
 * Stored as `horses.gait_thresholds` (jsonb), null when the horse has never
 * customised it. See supabase/migrations for the (not yet applied) column —
 * MORNING_TODO.md has the exact SQL for Guus to run.
 */
export interface HorseGaitOverride {
  walkMax?: number;
  trotMax?: number;
}
