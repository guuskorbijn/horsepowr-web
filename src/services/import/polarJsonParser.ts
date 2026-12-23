import { z } from 'zod';
import { MAX_FILE_BYTES } from '@/services/import/importLimits';
import {
  ImportError,
  type ActivityFileInput,
  type ActivityParser,
  type ParsedActivity,
  type ParsedGpsSample,
  type ParsedHrSample,
} from '@/services/import/types';

/**
 * A `training-session_*.json` from a rider's Polar personal data export — the
 * `polar_export` archive rides in the inbox. SAME READING RULES as the app's
 * archive importer (horsepowr `scripts/import/polar-archive/activity/
 * polarJsonParser.ts`), adapted to this repo's parser interface; the two
 * copies are a known duplication until the shared import package exists
 * (ROADMAP "Shared import package"). Change both or neither.
 *
 * - Times are LOCAL wall-clock with the offset in `timezoneOffsetMinutes`;
 *   HR samples every `intervalMillis` from the exercise start; way points carry
 *   `elapsedMillis` from the route start. Everything becomes UTC here.
 * - SPEED is km/h in this export; stored as m/s.
 * - Missing values are the string "NaN".
 * - RR intervals have no timestamps: laid end to end from the start and
 *   attached to the HR sample of the second they end in (as the H10 delivers).
 */

const num = z.union([z.number(), z.string()]).transform((v) => (typeof v === 'number' ? v : Number(v)));

const sampleSchema = z.object({
  type: z.string(),
  intervalMillis: num.optional(),
  values: z.array(num).optional(),
});

const exerciseSchema = z.object({
  startTime: z.string(),
  samples: z
    .object({
      samples: z.array(sampleSchema).optional(),
      rrSamples: z.array(z.object({ durationMillis: num })).optional(),
    })
    .optional(),
  routes: z
    .object({
      route: z
        .object({
          startTime: z.string().optional(),
          wayPoints: z
            .array(
              z.object({
                latitude: num,
                longitude: num,
                altitude: num.optional(),
                elapsedMillis: num.optional().default(0),
              }),
            )
            .optional(),
        })
        .optional(),
    })
    .optional(),
});

const polarSessionSchema = z.object({
  identifier: z.object({ id: z.union([z.string(), z.number()]).transform(String) }),
  startTime: z.string(),
  timezoneOffsetMinutes: num.optional(),
  sport: z.object({ id: z.union([z.string(), z.number()]).transform(String) }).optional(),
  exercises: z.array(exerciseSchema).optional(),
});

/** Local wall-clock + offset (minutes east of UTC) → epoch ms, or null. */
export function localToUtcMs(local: string, offsetMinutes: number): number | null {
  const ms = Date.parse(`${local.replace(/Z$/, '')}Z`);
  return Number.isNaN(ms) ? null : ms - offsetMinutes * 60_000;
}

const iso = (ms: number): string => new Date(ms).toISOString();

function decode(bytes: Uint8Array): string {
  if (bytes.byteLength > MAX_FILE_BYTES) throw new ImportError('too-large');
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch (err: unknown) {
    throw new ImportError('unreadable', err instanceof Error ? err.message : 'not UTF-8');
  }
}

export const polarJsonParser: ActivityParser = {
  format: 'polar-json',
  extensions: ['.json'],

  canParse(input: ActivityFileInput): boolean {
    const head = new TextDecoder('utf-8').decode(input.bytes.subarray(0, 2048));
    return /^\s*\{/.test(head) && head.includes('"identifier"');
  },

  parse(input: ActivityFileInput): ParsedActivity {
    let raw: unknown;
    try {
      raw = JSON.parse(decode(input.bytes));
    } catch (err: unknown) {
      if (err instanceof ImportError) throw err;
      throw new ImportError('unreadable', err instanceof Error ? err.message : 'malformed JSON');
    }
    const parsed = polarSessionSchema.safeParse(raw);
    if (!parsed.success) throw new ImportError('content-mismatch', parsed.error.issues[0]?.message);
    const session = parsed.data;
    const offset = session.timezoneOffsetMinutes ?? 0;
    const startMs = localToUtcMs(session.startTime, offset);
    if (startMs === null) throw new ImportError('unreadable', 'startTime');
    const exercise = session.exercises?.[0];

    const hr: ParsedHrSample[] = [];
    const gps: ParsedGpsSample[] = [];
    if (exercise !== undefined) {
      const exStart = localToUtcMs(exercise.startTime, offset) ?? startMs;
      const streams = new Map((exercise.samples?.samples ?? []).map((s) => [s.type, s]));
      const hrStream = streams.get('HEART_RATE');
      const interval = hrStream?.intervalMillis ?? 1000;

      const rrByIndex = new Map<number, number[]>();
      let elapsed = 0;
      for (const rr of exercise.samples?.rrSamples ?? []) {
        if (!Number.isFinite(rr.durationMillis) || rr.durationMillis <= 0) continue;
        elapsed += rr.durationMillis;
        const index = Math.floor(elapsed / interval);
        const list = rrByIndex.get(index) ?? [];
        list.push(Math.round(rr.durationMillis));
        rrByIndex.set(index, list);
      }

      (hrStream?.values ?? []).forEach((bpm, i) => {
        if (!Number.isFinite(bpm)) return;
        hr.push({ timestamp: iso(exStart + i * interval), bpm, rrMs: rrByIndex.get(i) ?? null });
      });

      const route = exercise.routes?.route;
      const routeStart = route?.startTime !== undefined ? (localToUtcMs(route.startTime, offset) ?? exStart) : exStart;
      const speed = streams.get('SPEED');
      const speedInterval = speed?.intervalMillis ?? 1000;
      for (const point of route?.wayPoints ?? []) {
        const at = routeStart + point.elapsedMillis;
        const kmh = speed?.values?.[Math.round((at - exStart) / speedInterval)];
        gps.push({
          timestamp: iso(at),
          lat: point.latitude,
          lng: point.longitude,
          speedMs: kmh !== undefined && Number.isFinite(kmh) ? Math.round((kmh / 3.6) * 100) / 100 : null,
          altitudeM: point.altitude !== undefined && Number.isFinite(point.altitude) ? point.altitude : null,
        });
      }
    }

    return { format: 'polar-json', startedAt: iso(startMs), hr, gps, sport: session.sport?.id ?? null, warnings: [] };
  },
};
