import { describe, expect, it } from 'vitest';
import { fakeSupa, type Call } from '@/test/fakeSupabase';
import { StableNoteConflictError } from '@/data/stableNoteRepository';
import { noteForSlot, saveStableNoteWeb } from '@/services/stableNotes/stableNoteWeb';
import type { StableNoteRow } from '@/types/db';

const note = (over: Partial<StableNoteRow> = {}): StableNoteRow => ({
  id: 'n1',
  org_id: 'org',
  scope: 'day',
  date: '2026-12-23',
  body: 'Farrier at 10',
  created_by: 'u1',
  created_at: '2026-12-23T08:00:00Z',
  updated_at: '2026-12-23T08:00:00Z',
  updated_by: 'u1',
  deleted_at: null,
  ...over,
});
const arg = (calls: Call[], method: string): unknown => calls.find((c) => c.method === method)?.args[0];

describe('stable notes on the web', () => {
  it('finds the week note by its Monday and the day note by its day', () => {
    const notes = [note(), note({ id: 'w', scope: 'week', date: '2026-12-21', body: 'Week' })];
    expect(noteForSlot(notes, 'week', '2026-12-24')?.id).toBe('w');
    expect(noteForSlot(notes, 'day', '2026-12-23')?.id).toBe('n1');
    expect(noteForSlot(notes, 'day', '2026-12-24')).toBeNull();
  });

  it('inserts a new note on the slot date, trimmed, with a client id', async () => {
    const { supa, queries } = fakeSupa(() => ({ data: note(), error: null }));
    const outcome = await saveStableNoteWeb(supa, {
      orgId: 'org', scope: 'week', dayKey: '2026-12-24', body: '  Vet round Friday ', base: null, newId: () => 'id-1',
    });
    expect(outcome).toBe('saved');
    expect(arg(queries[0]!, 'insert')).toEqual({ id: 'id-1', org_id: 'org', scope: 'week', date: '2026-12-21', body: 'Vet round Friday' });
  });

  it('turns a unique-slot violation into a conflict', async () => {
    const { supa } = fakeSupa(() => ({ data: null, error: { message: 'dup', code: '23505' } }));
    await expect(
      saveStableNoteWeb(supa, { orgId: 'org', scope: 'day', dayKey: '2026-12-23', body: 'x', base: null }),
    ).rejects.toBeInstanceOf(StableNoteConflictError);
  });

  it('guards an edit on the updated_at it read; zero rows = conflict', async () => {
    const { supa, queries } = fakeSupa(() => ({ data: [], error: null }));
    await expect(
      saveStableNoteWeb(supa, { orgId: 'org', scope: 'day', dayKey: '2026-12-23', body: 'New', base: note() }),
    ).rejects.toBeInstanceOf(StableNoteConflictError);
    const calls = queries[0]!;
    expect(arg(calls, 'update')).toEqual({ body: 'New' });
    expect(calls.some((c) => c.method === 'eq' && c.args[0] === 'updated_at' && c.args[1] === '2026-12-23T08:00:00Z')).toBe(true);
  });

  it('clears with a tombstone (never a DELETE); empty and unchanged bodies are no-ops', async () => {
    const { supa, queries } = fakeSupa(() => ({ data: [note({ deleted_at: 'now' })], error: null }));
    expect(
      await saveStableNoteWeb(supa, { orgId: 'org', scope: 'day', dayKey: '2026-12-23', body: '   ', base: note(), nowIso: () => 'T' }),
    ).toBe('cleared');
    expect(arg(queries[0]!, 'update')).toEqual({ deleted_at: 'T' });
    expect(await saveStableNoteWeb(supa, { orgId: 'org', scope: 'day', dayKey: '2026-12-23', body: '', base: null })).toBe('unchanged');
    expect(await saveStableNoteWeb(supa, { orgId: 'org', scope: 'day', dayKey: '2026-12-23', body: 'Farrier at 10 ', base: note() })).toBe('unchanged');
    expect(queries).toHaveLength(1);
  });

  it('refuses a body over 2000 characters before any write', async () => {
    const { supa, queries } = fakeSupa(() => ({ data: null, error: null }));
    await expect(
      saveStableNoteWeb(supa, { orgId: 'org', scope: 'day', dayKey: '2026-12-23', body: 'x'.repeat(2001), base: null }),
    ).rejects.toThrow();
    expect(queries).toHaveLength(0);
  });
});
