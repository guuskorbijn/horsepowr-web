import { describe, expect, it } from 'vitest';
import {
  bulkAssignTargets,
  eventTypeForKind,
  insertFromCreate,
  movePatch,
  outcomePatch,
  quickAddItem,
  writeTargetFor,
} from './boardActions';
import type { ActivityType } from '@/types/people';

const TYPE: ActivityType = { id: 't-1', org_id: 'o', kind: 'training', name: 'Flatwork', colour: '#112233', sort: 1, archived: false };

describe('writeTargetFor', () => {
  it('writes a series occurrence as an override and a one-off as a guarded update', () => {
    expect(writeTargetFor({ event_id: 'e', original_start: '2027-01-04T08:00:00Z', recurring: true }, 'v1')).toEqual({
      kind: 'occurrence', eventId: 'e', originalStart: '2027-01-04T08:00:00Z',
    });
    expect(writeTargetFor({ event_id: 'e', original_start: null, recurring: false }, 'v1')).toEqual({
      kind: 'event', eventId: 'e', expectedUpdatedAt: 'v1',
    });
  });
});

describe('outcomePatch', () => {
  it('clears reason and note unless not_done', () => {
    expect(outcomePatch({ status: 'done' })).toEqual({ status: 'done', not_done_reason: null, not_done_note: null });
    expect(outcomePatch({ status: 'planned' })).toEqual({ status: 'planned', not_done_reason: null, not_done_note: null });
  });

  it('keeps a trimmed note and refuses one over 500 characters', () => {
    expect(outcomePatch({ status: 'not_done', reason: 'ground', note: '  frozen  ' })).toEqual({
      status: 'not_done', not_done_reason: 'ground', not_done_note: 'frozen',
    });
    expect(outcomePatch({ status: 'not_done', reason: null, note: ' ' })).toMatchObject({ not_done_note: null });
    expect(outcomePatch({ status: 'not_done', reason: 'other', note: 'x'.repeat(501) })).toEqual({ error: 'note_too_long' });
  });
});

describe('movePatch', () => {
  it('keeps the wall-clock time in the item zone across the EU DST switch', () => {
    // 09:00 Amsterdam on Fri 26 Mar 2027 (CET) → Mon 29 Mar (CEST).
    expect(
      movePatch({ starts_at: '2027-03-26T08:00:00.000Z', ends_at: '2027-03-26T08:45:00.000Z', timezone: 'Europe/Amsterdam' }, '2027-03-29'),
    ).toEqual({ starts_at: '2027-03-29T07:00:00.000Z', ends_at: '2027-03-29T07:45:00.000Z' });
  });

  it('returns null when dropped on its own day', () => {
    expect(movePatch({ starts_at: '2027-03-26T08:00:00.000Z', ends_at: null, timezone: 'Europe/Amsterdam' }, '2027-03-26')).toBeNull();
  });
});

describe('quickAddItem', () => {
  const base = { horseId: 'h', dayKey: '2027-01-20', time: null, activityType: TYPE, personId: 'p', title: '', timeZone: 'America/Mexico_City', locationId: 'loc-mx' };

  it('builds an all-day item in the horse zone, titled after the activity type', () => {
    const result = quickAddItem(base);
    expect(result).toEqual({
      ok: true,
      item: expect.objectContaining({
        type: 'training', title: 'Flatwork', all_day: true, starts_at: '2027-01-20T06:00:00.000Z', ends_at: null,
        timezone: 'America/Mexico_City', horse_id: 'h', assignee_person_id: 'p', activity_type_id: 't-1', location_id: 'loc-mx',
      }),
    });
  });

  it('builds a timed item of 45 minutes (Breda planner, Mexico horse = Mexico time)', () => {
    const result = quickAddItem({ ...base, time: '09:00', title: 'Hack' });
    expect(result).toMatchObject({ ok: true, item: { starts_at: '2027-01-20T15:00:00.000Z', ends_at: '2027-01-20T15:45:00.000Z', title: 'Hack', all_day: false } });
  });

  it('refuses a missing title, bad day or bad time', () => {
    expect(quickAddItem({ ...base, activityType: null })).toEqual({ ok: false, problem: 'title' });
    expect(quickAddItem({ ...base, dayKey: '2027-02-30x' })).toEqual({ ok: false, problem: 'day' });
    expect(quickAddItem({ ...base, time: '25:00' })).toEqual({ ok: false, problem: 'time' });
  });
});

describe('helpers', () => {
  it('maps activity kinds to event types', () => {
    expect(eventTypeForKind('training')).toBe('training');
    expect(eventTypeForKind('competition')).toBe('competition');
    expect(eventTypeForKind('health')).toBe('other');
  });

  it('bulk assign touches the chosen horses, skipping cancelled items', () => {
    const occ = [
      { horse_id: 'a', status: 'planned' as const },
      { horse_id: 'a', status: 'cancelled' as const },
      { horse_id: 'b', status: 'done' as const },
      { horse_id: null, status: 'planned' as const },
    ];
    expect(bulkAssignTargets(occ, new Set(['a', 'b']))).toEqual([occ[0], occ[2]]);
  });

  it('turns a week-copy create into a row', () => {
    expect(
      insertFromCreate({ type: 'training', title: 'T', startsAt: 's', timeZone: 'UTC', assigneePersonId: 'p', activityTypeId: 't' }),
    ).toEqual({
      type: 'training', title: 'T', notes: null, starts_at: 's', ends_at: null, all_day: false, timezone: 'UTC',
      horse_id: null, location_id: null, assignee_id: null, assignee_person_id: 'p', activity_type_id: 't',
      training_type: null, targets: null,
    });
  });
});
