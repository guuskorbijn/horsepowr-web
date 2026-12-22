/**
 * MIRRORED FROM THE MOBILE REPO — do not edit here.
 * Vendored from the mobile repo, commit 006d8a1, do not edit here.
 *
 * Source: horsepowr/src/types/stableNote.ts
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

/** F25 stable note: one per org per day (scope 'day'), optionally one per week (scope 'week', date = Monday). */
export type StableNoteScope = 'day' | 'week';

export interface StableNote {
  /** Client-generated (offline-first), like calendar events. */
  id: string;
  org_id: string;
  scope: StableNoteScope;
  /** YYYY-MM-DD; the Monday for a week note. */
  date: string;
  body: string;
  created_by: string | null;
  /** Server clock (trigger); '' for a row the server has not seen yet. */
  updated_at: string;
  /** Server-set (trigger): who wrote the current body. */
  updated_by: string | null;
  deleted_at: string | null;
}

export const STABLE_NOTE_MAX_LENGTH = 2000;
