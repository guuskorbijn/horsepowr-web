import { describe, expect, it } from 'vitest';
import { localToUtcMs, polarJsonParser } from '@/services/import/polarJsonParser';
import { ImportError } from '@/services/import/types';

// Same cases as the app importer's tests (scripts/import/polar-archive/__tests__/
// activity.test.ts): the two copies must read a file identically.
const enc = (s: string): { fileName: string; bytes: Uint8Array } => ({ fileName: 'ride.json', bytes: new TextEncoder().encode(s) });

const polarJson = (overrides: Record<string, unknown> = {}): string =>
  JSON.stringify({
    identifier: { id: 123 },
    startTime: '2019-01-09T08:50:00',
    timezoneOffsetMinutes: 60,
    note: 'Test',
    sport: { id: '54' },
    exercises: [
      {
        startTime: '2019-01-09T08:50:00',
        samples: {
          samples: [
            { type: 'HEART_RATE', intervalMillis: 1000, values: ['NaN', 100, 101] },
            { type: 'SPEED', intervalMillis: 1000, values: ['NaN', 36, 18] },
          ],
          rrSamples: [{ durationMillis: 600 }, { durationMillis: 600 }, { durationMillis: 600 }],
        },
        routes: {
          route: {
            startTime: '2019-01-09T08:50:00.000',
            wayPoints: [
              { latitude: 51.5, longitude: 4.7, altitude: 5 },
              { latitude: 51.5001, longitude: 4.7001, altitude: 5, elapsedMillis: 1000 },
            ],
          },
        },
      },
    ],
    ...overrides,
  });

describe('polarJsonParser (web copy of the archive importer parser)', () => {
  it('converts local time + offset to UTC', () => {
    expect(new Date(localToUtcMs('2019-01-09T08:50:00', 60)!).toISOString()).toBe('2019-01-09T07:50:00.000Z');
  });

  it('reads HR (NaN skipped), km/h speed as m/s, way points without elapsedMillis, and RR per second', () => {
    const parsed = polarJsonParser.parse(enc(polarJson()));
    expect(parsed.startedAt).toBe('2019-01-09T07:50:00.000Z');
    expect(parsed.hr.map((s) => [s.timestamp, s.bpm])).toEqual([
      ['2019-01-09T07:50:01.000Z', 100],
      ['2019-01-09T07:50:02.000Z', 101],
    ]);
    expect(parsed.hr[0]!.rrMs).toEqual([600, 600]);
    expect(parsed.gps[0]).toMatchObject({ timestamp: '2019-01-09T07:50:00.000Z', speedMs: null });
    expect(parsed.gps[1]).toMatchObject({ timestamp: '2019-01-09T07:50:01.000Z', speedMs: 10 });
  });

  it('refuses a file that is not a Polar session; sniffs only Polar JSON', () => {
    expect(() => polarJsonParser.parse(enc('{"foo":1}'))).toThrow(ImportError);
    expect(polarJsonParser.canParse(enc(polarJson()))).toBe(true);
    expect(polarJsonParser.canParse(enc('<TrainingCenterDatabase/>'))).toBe(false);
  });
});
