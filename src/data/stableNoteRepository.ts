import type { Supa } from '@/lib/supabase/types';
import { RepositoryError, unwrap } from '@/data/errors';
import type { StableNoteRow } from '@/types/db';
import type { StableNoteScope } from '@/types/stableNote';

/**
 * F25 stable notes (20261223000000). Read: the org; write: is_staff() (RLS).
 * No DELETE grant: clearing a note is a `deleted_at` tombstone. The web is
 * online-only, so instead of the app's outbox it uses the same guard: every
 * update is conditional on the `updated_at` it read, and one live note per
 * slot is a unique index — a lost race becomes a conflict, never an overwrite.
 */

export class StableNoteConflictError extends Error {
  constructor() {
    super('stable note changed or was written by someone else first');
    this.name = 'StableNoteConflictError';
  }
}

const COLUMNS = 'id, org_id, scope, date, body, created_by, created_at, updated_at, updated_by, deleted_at';

/** Live day notes in [fromKey, toKey] and the week notes whose Monday is in it. */
export async function listStableNotes(
  supa: Supa,
  orgId: string,
  fromKey: string,
  toKey: string,
): Promise<StableNoteRow[]> {
  return unwrap<StableNoteRow[]>(
    await supa
      .from('stable_notes')
      .select(COLUMNS)
      .eq('org_id', orgId)
      .is('deleted_at', null)
      .gte('date', fromKey)
      .lte('date', toKey),
    'listStableNotes',
  );
}

export async function insertStableNote(
  supa: Supa,
  input: { id: string; orgId: string; scope: StableNoteScope; date: string; body: string },
): Promise<StableNoteRow> {
  const result = await supa
    .from('stable_notes')
    .insert({ id: input.id, org_id: input.orgId, scope: input.scope, date: input.date, body: input.body })
    .select(COLUMNS)
    .single();
  // 23505: someone else's live note already holds this slot.
  if (result.error?.code === '23505') throw new StableNoteConflictError();
  return unwrap<StableNoteRow>(result, 'insertStableNote');
}

/** Body change (or tombstone) guarded on the `updated_at` the writer saw. */
export async function updateStableNote(
  supa: Supa,
  id: string,
  baseUpdatedAt: string,
  patch: { body: string } | { deleted_at: string },
): Promise<StableNoteRow> {
  const result = await supa
    .from('stable_notes')
    .update(patch)
    .eq('id', id)
    .eq('updated_at', baseUpdatedAt)
    .is('deleted_at', null)
    .select(COLUMNS);
  if (result.error) throw new RepositoryError(`updateStableNote: ${result.error.message}`, result.error);
  const row = result.data?.[0];
  if (!row) throw new StableNoteConflictError();
  return row as StableNoteRow;
}
