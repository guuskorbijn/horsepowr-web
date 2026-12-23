/**
 * MIRRORED FROM THE MOBILE REPO — do not edit here.
 * Vendored from the mobile repo, commit 006d8a1, do not edit here.
 *
 * Source: horsepowr/src/services/stableNotes/stableNoteRules.ts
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

import { STABLE_NOTE_MAX_LENGTH, type StableNoteScope } from '@/types/stableNote';
import { civilDayKey, parseCivilDayKey, startOfCivilWeek } from '@/services/time/civilDate';

/**
 * PURE stable-note rules (F25), shared by the app's offline service and
 * (mirrored) the web planning board: which slot a day belongs to, and what a
 * valid body is. The database enforces the same (stable_notes checks).
 */

export class StableNoteRuleError extends Error {
  constructor(
    message: string,
    readonly code: 'invalid-day' | 'too-long',
  ) {
    super(message);
    this.name = 'StableNoteRuleError';
  }
}

/** A week note is keyed on the Monday of its week. */
export function weekNoteDate(dayKey: string): string {
  const day = parseCivilDayKey(dayKey);
  if (!day) throw new StableNoteRuleError(`Invalid day: ${dayKey}`, 'invalid-day');
  return civilDayKey(startOfCivilWeek(day, 1));
}

/** The date a note for `dayKey` is stored under. */
export function slotDate(scope: StableNoteScope, dayKey: string): string {
  if (scope === 'week') return weekNoteDate(dayKey);
  if (!parseCivilDayKey(dayKey)) throw new StableNoteRuleError(`Invalid day: ${dayKey}`, 'invalid-day');
  return dayKey;
}

/** Trimmed body; '' means "clear the note". Throws when too long. */
export function normaliseNoteBody(body: string): string {
  const text = body.trim();
  if (text.length > STABLE_NOTE_MAX_LENGTH) {
    throw new StableNoteRuleError(`A stable note is at most ${STABLE_NOTE_MAX_LENGTH} characters.`, 'too-long');
  }
  return text;
}
