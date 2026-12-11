import { describe, expect, it } from 'vitest';
import { fakeSupa, tableOf } from '@/test/fakeSupabase';
import { insertPlanItems, listActivityTypes, listPeople, patchEventGuarded, patchOccurrence } from './planningRepository';
import { applyToMany } from '@/services/planning/planningWrites';

describe('planningRepository', () => {
  it('lists people without tombstones and activity types incl. archived', async () => {
    const { supa, queries } = fakeSupa((calls) =>
      tableOf(calls) === 'people'
        ? { data: [{ id: 'p', org_id: 'o', display_name: 'Rider', initials: 'RI', role_hint: 'rider', profile_id: null, active: false }], error: null }
        : { data: [{ id: 't', org_id: 'o', kind: 'health', name: 'Laser', colour: null, sort: 2, archived: true }], error: null },
    );
    expect(await listPeople(supa, 'o')).toEqual([expect.objectContaining({ id: 'p', active: false, initials: 'RI' })]);
    expect(await listActivityTypes(supa, 'o')).toEqual([expect.objectContaining({ id: 't', archived: true })]);
    expect(queries[0]).toEqual(expect.arrayContaining([{ method: 'is', args: ['deleted_at', null] }]));
    expect(queries[1]!.some((c) => c.method === 'eq' && c.args[0] === 'archived')).toBe(false);
  });

  it('guards an event update on updated_at and reports a conflict on 0 rows', async () => {
    const { supa, queries } = fakeSupa(() => ({ data: null, error: null }));
    expect(await patchEventGuarded(supa, 'e', { status: 'done' }, 'v1')).toBe('conflict');
    expect(queries[0]).toEqual(expect.arrayContaining([
      { method: 'update', args: [{ status: 'done' }] },
      { method: 'eq', args: ['updated_at', 'v1'] },
    ]));
    const ok = fakeSupa(() => ({ data: { id: 'e' }, error: null }));
    expect(await patchEventGuarded(ok.supa, 'e', { status: 'done' }, 'v1')).toBe('ok');
  });

  it('upserts an occurrence override keyed on event + original start', async () => {
    const { supa, queries } = fakeSupa(() => ({ data: { id: 'o1' }, error: null }));
    await patchOccurrence(supa, 'e', '2027-01-04T08:00:00Z', { status: 'not_done', not_done_reason: 'weather', not_done_note: null });
    expect(queries[0]).toEqual(expect.arrayContaining([
      { method: 'upsert', args: [
        { event_id: 'e', original_start: '2027-01-04T08:00:00Z', status: 'not_done', not_done_reason: 'weather', not_done_note: null },
        { onConflict: 'event_id,original_start' },
      ] },
    ]));
  });

  it('inserts plan items as planned with client ids and surfaces errors', async () => {
    const { supa, queries } = fakeSupa(() => ({ data: [{ id: 'x' }], error: null }));
    const item = {
      type: 'training' as const, title: 'T', notes: null, starts_at: 's', ends_at: null, all_day: true, timezone: 'UTC',
      horse_id: 'h', location_id: null, assignee_id: null, assignee_person_id: null, activity_type_id: null, training_type: null, targets: null,
    };
    expect(await insertPlanItems(supa, [item], { orgId: 'o', userId: 'u' })).toBe(1);
    const rows = queries[0]!.find((c) => c.method === 'insert')!.args[0] as Array<Record<string, unknown>>;
    expect(rows[0]).toMatchObject({ org_id: 'o', created_by: 'u', status: 'planned', recurrence_rule: null });
    expect(typeof rows[0]!['id']).toBe('string');
    expect(await insertPlanItems(supa, [], { orgId: 'o', userId: 'u' })).toBe(0);
    const bad = fakeSupa(() => ({ data: null, error: { message: 'rls' } }));
    await expect(insertPlanItems(bad.supa, [item], { orgId: 'o', userId: 'u' })).rejects.toThrow('rls');
  });
});

describe('applyToMany', () => {
  it('writes series occurrences as overrides, one-offs once, and collects conflicts', async () => {
    const { supa, queries } = fakeSupa((calls) =>
      tableOf(calls) === 'calendar_events' ? { data: null, error: null } : { data: { id: 'ov' }, error: null },
    );
    const base = { horse_id: 'h', status: 'planned' as const, starts_at: 's', ends_at: null, timezone: 'UTC' };
    const summary = await applyToMany(
      supa,
      [
        { ...base, event_id: 'series', original_start: '2027-01-04T08:00:00Z', recurring: true },
        { ...base, event_id: 'one', original_start: null, recurring: false },
        { ...base, event_id: 'one', original_start: null, recurring: false },
      ],
      new Map([['series', { updated_at: 'v' }], ['one', { updated_at: 'v' }]]),
      () => ({ assignee_person_id: 'p', horse_id: 'other' }),
    );
    expect(summary).toEqual({ written: 1, conflicts: ['one'] });
    expect(queries).toHaveLength(2);
    const upsert = queries[0]!.find((c) => c.method === 'upsert')!.args[0] as Record<string, unknown>;
    expect(upsert).not.toHaveProperty('horse_id');
  });
});
