import { describe, expect, it } from 'vitest';
import { computeHorseGlance } from './horseGlance';

describe('computeHorseGlance', () => {
  it('sums today, finds the last ride and the soonest expiry', () => {
    const g = computeHorseGlance({
      todayKey: '2026-12-11',
      sessions: [
        { started_at: '2026-12-11T08:00:00Z', ended_at: '2026-12-11T08:45:00Z' },
        { started_at: '2026-12-08T08:00:00Z', ended_at: '2026-12-08T09:00:00Z' },
      ],
      health: [
        { kind: 'vaccination', title: 'Flu', valid_until: '2026-12-20', deleted_at: null },
        { kind: 'farrier', title: 'Shoes', valid_until: '2026-12-15', deleted_at: null },
        { kind: 'dental', title: 'Old', valid_until: '2026-12-12', deleted_at: '2026-12-01T00:00:00Z' },
      ],
    });
    expect(g.todayMinutes).toBe(45);
    expect(g.lastRide).toEqual({ daysAgo: 0, minutes: 45 });
    expect(g.nextCare).toEqual({ kind: 'farrier', title: 'Shoes', daysLeft: 4 });
    expect(g.sessionCount).toBe(2);
  });

  it('is empty without data', () => {
    const g = computeHorseGlance({ todayKey: '2026-12-11', sessions: [], health: [] });
    expect(g).toEqual({ todayMinutes: 0, lastRide: null, nextCare: null, sessionCount: 0 });
  });
});
