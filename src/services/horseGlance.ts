/**
 * PURE: the four facts at the top of a horse's page (UI plan 1.6) — the web
 * twin of the phone app's horse glance grid. Descriptive only: minutes,
 * days and dates, never a judgment.
 */
export interface HorseGlance {
  /** Minutes ridden today (finished sessions started today). */
  todayMinutes: number;
  lastRide: { daysAgo: number; minutes: number | null } | null;
  /** The first upcoming or most recently lapsed expiry. */
  nextCare: { kind: string; title: string; daysLeft: number } | null;
  sessionCount: number;
}

const DAY_MS = 86_400_000;

function dayIndex(key: string): number {
  return Math.floor(Date.parse(`${key}T00:00:00Z`) / DAY_MS);
}

function minutesOf(s: { started_at: string; ended_at: string | null }): number | null {
  if (s.ended_at === null) return null;
  return Math.max(0, Math.round((Date.parse(s.ended_at) - Date.parse(s.started_at)) / 60_000));
}

export function computeHorseGlance(input: {
  /** YYYY-MM-DD in the reader's zone. */
  todayKey: string;
  sessions: readonly { started_at: string; ended_at: string | null }[];
  health: readonly { kind: string; title: string; valid_until: string | null; deleted_at: string | null }[];
}): HorseGlance {
  const today = dayIndex(input.todayKey);
  let todayMinutes = 0;
  let last: { started_at: string; ended_at: string | null } | null = null;
  for (const s of input.sessions) {
    const day = dayIndex(s.started_at.slice(0, 10));
    if (day === today) todayMinutes += minutesOf(s) ?? 0;
    if (last === null || s.started_at > last.started_at) last = s;
  }
  let nextCare: HorseGlance['nextCare'] = null;
  for (const r of input.health) {
    if (r.deleted_at !== null || r.valid_until === null) continue;
    const daysLeft = dayIndex(r.valid_until) - today;
    if (nextCare === null || daysLeft < nextCare.daysLeft) nextCare = { kind: r.kind, title: r.title, daysLeft };
  }
  return {
    todayMinutes,
    lastRide: last === null ? null : { daysAgo: Math.max(0, today - dayIndex(last.started_at.slice(0, 10))), minutes: minutesOf(last) },
    nextCare,
    sessionCount: input.sessions.length,
  };
}
