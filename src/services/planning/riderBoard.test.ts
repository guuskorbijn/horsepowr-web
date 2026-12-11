import { describe, expect, it } from 'vitest';
import { meOf, peopleCounts, personWeekKeys } from './riderBoard';
import type { EventOccurrence } from '@/types/calendar';
import type { Person } from '@/types/people';

const DAYS = ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-09', '2027-01-10'];
const person = (id: string, extra: Partial<Person> = {}): Person => ({
  id, org_id: 'o', display_name: id.toUpperCase(), initials: null, role_hint: 'rider', profile_id: null, active: true, ...extra,
});
const occ = (key: string, startsAt: string, extra: Partial<EventOccurrence> = {}): EventOccurrence =>
  ({
    key, event_id: key, original_start: null, recurring: false, horse_id: 'h', type: 'training', title: key,
    notes: null, starts_at: startsAt, ends_at: null, all_day: false, timezone: 'Europe/Amsterdam', location_id: null,
    assignee_id: null, status: 'planned', targets: null, training_type: null, ...extra,
  }) as EventOccurrence;

describe('rider board', () => {
  const items = [
    occ('a', '2027-01-04T08:00:00Z', { assignee_person_id: 'anna' }),
    occ('b', '2027-01-04T07:00:00Z', { assignee_id: 'acct-anna' }),
    occ('c', '2027-01-05T08:00:00Z', { assignee_person_id: 'anna', status: 'cancelled' }),
    occ('d', '2027-01-12T08:00:00Z', { assignee_person_id: 'anna' }),
    occ('e', '2027-01-06T08:00:00Z', { assignee_person_id: 'bob' }),
    // A Mexico item on Sunday evening local = Monday in Breda: placed on ITS OWN day.
    occ('f', '2027-01-11T02:00:00Z', { assignee_person_id: 'bob', timezone: 'America/Mexico_City' }),
  ];

  it('counts today and this week per active person, linked account included', () => {
    const anna = person('anna', { profile_id: 'acct-anna' });
    const counts = peopleCounts(items, [person('bob'), anna, person('gone', { active: false })], DAYS, '2027-01-04');
    expect(counts.map((c) => [c.person.id, c.today, c.week])).toEqual([['anna', 2, 2], ['bob', 0, 2]]);
  });

  it('lists a person week by day and time', () => {
    const keys = personWeekKeys(items, person('anna', { profile_id: 'acct-anna' }), DAYS);
    expect(keys[0]).toEqual(['b', 'a']);
    expect(keys.slice(1).flat()).toEqual([]);
    expect(personWeekKeys(items, person('bob'), DAYS)[6]).toEqual(['f']);
  });

  it('never matches an account-less person on an empty assignee', () => {
    expect(meOf(person('x'))).toEqual({ profileId: '', personId: 'x' });
  });
});
