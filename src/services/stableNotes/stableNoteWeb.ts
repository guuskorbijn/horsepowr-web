import type { Supa } from '@/lib/supabase/types';
import { insertStableNote, updateStableNote } from '@/data/stableNoteRepository';
import { normaliseNoteBody, slotDate } from '@/services/stableNotes/stableNoteRules';
import type { StableNoteRow } from '@/types/db';
import type { StableNoteScope } from '@/types/stableNote';

/** The live note of a slot (day: that day; week: its Monday), if any. */
export function noteForSlot(
  notes: readonly StableNoteRow[],
  scope: StableNoteScope,
  dayKey: string,
): StableNoteRow | null {
  const date = slotDate(scope, dayKey);
  return notes.find((n) => n.scope === scope && n.date === date && n.deleted_at === null) ?? null;
}

export type SaveOutcome = 'saved' | 'cleared' | 'unchanged';

/**
 * Saves a stable note with the app's rules (mirrored stableNoteRules): the
 * body is trimmed and at most 2000 characters; an empty body clears the note
 * (tombstone). `base` is the note as the writer saw it; a concurrent change
 * throws StableNoteConflictError (the caller reloads and says so).
 */
export async function saveStableNoteWeb(
  supa: Supa,
  request: {
    orgId: string;
    scope: StableNoteScope;
    dayKey: string;
    body: string;
    base: StableNoteRow | null;
    newId?: () => string;
    nowIso?: () => string;
  },
): Promise<SaveOutcome> {
  const body = normaliseNoteBody(request.body);
  const { base } = request;
  if (base === null) {
    if (body === '') return 'unchanged';
    await insertStableNote(supa, {
      id: (request.newId ?? (() => crypto.randomUUID()))(),
      orgId: request.orgId,
      scope: request.scope,
      date: slotDate(request.scope, request.dayKey),
      body,
    });
    return 'saved';
  }
  if (body === base.body) return 'unchanged';
  if (body === '') {
    await updateStableNote(supa, base.id, base.updated_at, {
      deleted_at: (request.nowIso ?? (() => new Date().toISOString()))(),
    });
    return 'cleared';
  }
  await updateStableNote(supa, base.id, base.updated_at, { body });
  return 'saved';
}
