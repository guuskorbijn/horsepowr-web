/**
 * MIRRORED FROM THE MOBILE REPO — do not edit here.
 * Vendored from the mobile repo, commit f845dac, do not edit here.
 *
 * Source: horsepowr/src/services/session/planDeviation.ts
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

import type { SessionAnnotations } from '@/types/session';

type DeviationFields = Pick<SessionAnnotations, 'plan_deviation' | 'replaced_by' | 'deviation_reason' | 'deviation_note'>;

/**
 * Normalises the deviation fields to what the database accepts
 * (sessions_deviation_consistent): "replaced by" only for a replaced session,
 * reason and note only when the plan changed. Clearing the deviation clears
 * the rest, so switching back to "as planned" never fails a save.
 */
export function normaliseDeviation<T extends DeviationFields>(a: T): T {
  const changed = a.plan_deviation === 'adjusted' || a.plan_deviation === 'replaced';
  const note = a.deviation_note?.trim() ?? '';
  return {
    ...a,
    replaced_by: a.plan_deviation === 'replaced' ? a.replaced_by : null,
    deviation_reason: changed ? a.deviation_reason : null,
    deviation_note: changed && note.length > 0 ? note.slice(0, 500) : null,
  };
}
