/**
 * MIRRORED FROM THE MOBILE REPO — do not edit here.
 * Vendored from the mobile repo, commit 006d8a1, do not edit here.
 *
 * Source: horsepowr/src/services/report/activityReport.ts
 *
 * CLAUDE.md forbids importing the RN repo as a build dependency, and Vercel
 * builds this repo alone, so shared domain logic is copied rather than linked.
 * The copy is deliberate and checked: `npm run check:mirror` fails when this
 * file and its source have drifted, so the duplication is visible instead of
 * silent. Fix a bug in the mobile repo and re-run the mirror; never patch here.
 *
 * These modules are PURE on purpose — that is what makes them safe to mirror.
 * Anything touching Supabase, storage or React stays on its own side.
 */

/**
 * PURE: the activity report — what happened (or was planned) per horse over a
 * period, across the agenda (training & other items) and health & care.
 * One flat row list; the screen shows it, the exporters write it.
 */

import type { CalendarEventStatus, EventOccurrence } from '@/types/calendar';
import type { Contact, HealthRecord } from '@/types/health';
import type { ActivityType, Person } from '@/types/people';
import { addCivilDays, civilDayKey, parseCivilDayKey, startOfCivilWeek } from '@/services/time/civilDate';
import { formatZonedTime, utcToZonedCivil } from '@/services/time/timezone';
import { kindForEventType } from '@/services/planning/planningBoard';

export const REPORT_KINDS = ['all', 'training', 'health'] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];

/** Statuses across both sources: agenda statuses; health maps done → done, planned → planned. */
export const REPORT_STATUSES = ['planned', 'done', 'not_done', 'cancelled'] as const;
export type ReportStatus = CalendarEventStatus;

export interface ReportFilters {
  /** YYYY-MM-DD, inclusive. */
  fromKey: string;
  toKey: string;
  /** null = every horse. */
  horseIds: ReadonlySet<string> | null;
  kind: ReportKind;
  /** Empty = every status except cancelled. */
  statuses: ReadonlySet<ReportStatus>;
}

export interface ReportRow {
  /** Stable key for lists. */
  key: string;
  dayKey: string;
  /** Local time "HH:MM", or null for an all-day item / health record. */
  time: string | null;
  horseId: string;
  horse: string;
  source: 'agenda' | 'health';
  /** Activity type name, health kind key, or the event type. */
  activity: string;
  title: string;
  person: string | null;
  status: ReportStatus;
  /** Not-done reason key, or null. */
  reason: string | null;
  /** Free text: notes, medication details. */
  details: string | null;
  /** What a tap opens (F25 horse calendar). */
  ref: ReportRowRef;
  /**
   * Colour category: `agenda:<kind>` (training|competition|health|other) or
   * `care:<health kind>`; the activity type's own colour wins when set.
   */
  category: string;
  /** '#RRGGBB' from the activity type, or null. */
  colour: string | null;
}

export type ReportRowRef =
  | { kind: 'event'; eventId: string; originalStart: string | null }
  | { kind: 'health'; recordId: string };

export interface ReportInput {
  filters: ReportFilters;
  horses: ReadonlyArray<{ id: string; name: string }>;
  occurrences: readonly EventOccurrence[];
  healthRecords: readonly HealthRecord[];
  people: readonly Person[];
  activityTypes: readonly ActivityType[];
  contacts: readonly Contact[];
  /** Translates a health kind / event type / reason key for display. */
  label: (key: string) => string;
}

export interface ActivityReport {
  rows: ReportRow[];
  /** Per status, over the rows. */
  totals: Record<ReportStatus, number>;
  horseCount: number;
}

function statusAllowed(status: ReportStatus, statuses: ReadonlySet<ReportStatus>): boolean {
  return statuses.size === 0 ? status !== 'cancelled' : statuses.has(status);
}

export function buildActivityReport(input: ReportInput): ActivityReport {
  const { filters, label } = input;
  const horseName = new Map(input.horses.map((h) => [h.id, h.name]));
  const personName = new Map(input.people.map((p) => [p.id, p.display_name]));
  const contactName = new Map(input.contacts.map((c) => [c.id, c.name]));
  const typeName = new Map(input.activityTypes.map((t) => [t.id, t.name]));
  const typeByIdFull = new Map(input.activityTypes.map((t) => [t.id, t]));
  const inRange = (day: string): boolean => day >= filters.fromKey && day <= filters.toKey;
  const horseOk = (id: string | null): id is string =>
    id !== null && horseName.has(id) && (filters.horseIds === null || filters.horseIds.has(id));

  const rows: ReportRow[] = [];

  for (const o of input.occurrences) {
    if (!horseOk(o.horse_id)) continue;
    const activityType = o.activity_type_id ? typeByIdFull.get(o.activity_type_id) : undefined;
    // Health-type agenda items (vet/farrier visits) belong to the health half.
    const half: ReportKind = kindForEventType(o.type) === 'health' ? 'health' : 'training';
    // The colour category follows the label the stable chose, when there is one.
    const kind = activityType?.kind ?? kindForEventType(o.type);
    if (filters.kind !== 'all' && filters.kind !== half) continue;
    if (!statusAllowed(o.status, filters.statuses)) continue;
    const dayKey = civilDayKey(utcToZonedCivil(o.starts_at, o.timezone));
    if (!inRange(dayKey)) continue;
    rows.push({
      key: `a:${o.key}`,
      dayKey,
      time: o.all_day ? null : formatZonedTime(o.starts_at, o.timezone),
      horseId: o.horse_id,
      horse: horseName.get(o.horse_id)!,
      source: 'agenda',
      activity: (o.activity_type_id ? typeName.get(o.activity_type_id) : undefined) ?? label(`calendar.types.${o.type}`),
      title: o.title,
      person: o.assignee_person_id ? (personName.get(o.assignee_person_id) ?? null) : null,
      status: o.status,
      reason: o.not_done_reason ? label(`planning.notDone.reason.${o.not_done_reason}`) : null,
      details: o.notes,
      ref: { kind: 'event', eventId: o.event_id, originalStart: o.original_start },
      category: `agenda:${kind}`,
      colour: activityType?.colour ?? null,
    });
  }

  if (filters.kind !== 'training') {
    for (const r of input.healthRecords) {
      if (!horseOk(r.horse_id) || !inRange(r.occurred_on)) continue;
      const status: ReportStatus = r.done === false ? 'planned' : 'done';
      if (!statusAllowed(status, filters.statuses)) continue;
      const performer =
        (r.performed_by_person_id ? personName.get(r.performed_by_person_id) : undefined) ??
        (r.performed_by_contact_id ? contactName.get(r.performed_by_contact_id) : undefined) ??
        null;
      const medication = [r.medication_product, r.dose, r.route ? label(`health.route.${r.route}`) : null].filter(Boolean).join(' · ');
      rows.push({
        key: `h:${r.id}`,
        dayKey: r.occurred_on,
        time: null,
        horseId: r.horse_id,
        horse: horseName.get(r.horse_id)!,
        source: 'health',
        activity: label(`health.kind.${r.kind}`),
        title: r.title,
        person: performer,
        status,
        reason: null,
        details: [medication || null, r.body].filter(Boolean).join(' — ') || null,
        ref: { kind: 'health', recordId: r.id },
        category: `care:${r.kind}`,
        colour: null,
      });
    }
  }

  rows.sort(
    (a, b) =>
      a.dayKey.localeCompare(b.dayKey) ||
      a.horse.localeCompare(b.horse) ||
      (a.time ?? '').localeCompare(b.time ?? '') ||
      a.activity.localeCompare(b.activity) ||
      a.key.localeCompare(b.key),
  );
  const totals: Record<ReportStatus, number> = { planned: 0, done: 0, not_done: 0, cancelled: 0 };
  for (const row of rows) totals[row.status] += 1;
  return { rows, totals, horseCount: new Set(rows.map((r) => r.horseId)).size };
}

/** Column headers + cell values, shared by the xlsx and PDF exporters. */
export interface ReportTable {
  columns: string[];
  rows: Array<Array<string | null>>;
}

export function reportTable(report: ActivityReport, label: (key: string) => string, formatDay: (dayKey: string) => string): ReportTable {
  return {
    columns: ['date', 'time', 'horse', 'activity', 'title', 'person', 'status', 'reason', 'details'].map((c) => label(`report.column.${c}`)),
    rows: report.rows.map((r) => [
      formatDay(r.dayKey),
      r.time,
      r.horse,
      r.activity,
      r.title,
      r.person,
      label(`planning.status.${r.status}`),
      r.reason,
      r.details,
    ]),
  };
}

export const PERIOD_PRESETS = ['thisWeek', 'lastWeek', 'thisMonth', 'lastMonth', 'last30'] as const;
export type PeriodPreset = (typeof PERIOD_PRESETS)[number];

/** The inclusive day range a preset means, relative to `todayKey`. */
export function periodRange(preset: PeriodPreset, todayKey: string): { fromKey: string; toKey: string } {
  const today = parseCivilDayKey(todayKey);
  if (!today) throw new Error(`invalid day: ${todayKey}`);
  const week = startOfCivilWeek(today, 1);
  const monthStart = { ...today, day: 1 };
  const nextMonthStart = today.month === 12 ? { ...monthStart, year: today.year + 1, month: 1 } : { ...monthStart, month: today.month + 1 };
  const prevMonthStart = today.month === 1 ? { ...monthStart, year: today.year - 1, month: 12 } : { ...monthStart, month: today.month - 1 };
  switch (preset) {
    case 'thisWeek':
      return { fromKey: civilDayKey(week), toKey: civilDayKey(addCivilDays(week, 6)) };
    case 'lastWeek':
      return { fromKey: civilDayKey(addCivilDays(week, -7)), toKey: civilDayKey(addCivilDays(week, -1)) };
    case 'thisMonth':
      return { fromKey: civilDayKey(monthStart), toKey: civilDayKey(addCivilDays(nextMonthStart, -1)) };
    case 'lastMonth':
      return { fromKey: civilDayKey(prevMonthStart), toKey: civilDayKey(addCivilDays(monthStart, -1)) };
    case 'last30':
      return { fromKey: civilDayKey(addCivilDays(today, -29)), toKey: todayKey };
  }
}

/** Longest period a report reads in one go (agenda expansion is local work). */
export const MAX_REPORT_DAYS = 366;

export function validPeriod(fromKey: string, toKey: string): boolean {
  const a = parseCivilDayKey(fromKey);
  const b = parseCivilDayKey(toKey);
  if (!a || !b || fromKey > toKey) return false;
  const days = (Date.UTC(b.year, b.month - 1, b.day) - Date.UTC(a.year, a.month - 1, a.day)) / 86_400_000;
  return days < MAX_REPORT_DAYS;
}
