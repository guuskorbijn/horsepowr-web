/**
 * MIRRORED FROM THE MOBILE REPO — do not edit here.
 * Vendored from the mobile repo, commit 2b54c69, do not edit here.
 *
 * Source: horsepowr/src/services/report/horseCalendar.ts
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
 * PURE: F25 horse calendar — one horse's agenda items and health & care
 * records laid out per month (a week grid) or per year (12 small months).
 *
 * A DERIVED, read-only view: no entity of its own. The rows come from
 * `buildActivityReport` (the same rows the activity report and its PDF use),
 * so the calendar's PDF is the activity report for that horse and period.
 */

import type { ReportRow, ReportRowRef } from './activityReport';
import { addCivilDays, civilDayKey, civilWeekday, daysInMonth, parseCivilDayKey, startOfCivilWeek } from '@/services/time/civilDate';

export type HorseCalendarView = 'month' | 'year';

export interface CalendarEntry {
  key: string;
  dayKey: string;
  time: string | null;
  /** Activity type name / care kind label. */
  label: string;
  title: string;
  colour: string;
  category: string;
  status: ReportRow['status'];
  ref: ReportRowRef;
}

export interface MonthCell {
  dayKey: string;
  day: number;
  inMonth: boolean;
  entries: CalendarEntry[];
}

export interface YearDay {
  dayKey: string;
  count: number;
  /** Distinct colours of the day's entries, at most 3, in time order. */
  colours: string[];
}

export interface YearMonth {
  month: number;
  /** Leading blanks before day 1 (Monday-first). */
  offset: number;
  days: YearDay[];
}

/** Colour per category when no activity type colour is set. Calm, distinct, AA on white as dots. */
export const CATEGORY_COLOURS: Readonly<Record<string, string>> = {
  'agenda:training': '#2F6FDB',
  'agenda:competition': '#7C4DDB',
  'agenda:health': '#D9503A',
  'agenda:other': '#6B7A80',
  'care:vaccination': '#C2416B',
  'care:medication': '#C77712',
  'care:farrier': '#8A6A3A',
  'care:vet': '#D9503A',
  'care:therapy': '#1F9488',
  'care:soundness_check': '#2C86C9',
  'care:dentist': '#1F9488',
  'care:other': '#7C8A90',
};

/** Groups the many care kinds into the few colours a legend can explain. */
export function careColourGroup(kind: string): string {
  switch (kind) {
    case 'vaccination':
    case 'vaccination_influenza':
    case 'vaccination_ehv':
      return 'care:vaccination';
    case 'medication':
    case 'medicine_wash':
    case 'nebulising':
      return 'care:medication';
    case 'farrier':
      return 'care:farrier';
    case 'vet':
    case 'vet_check':
      return 'care:vet';
    case 'physio':
    case 'osteopath':
    case 'laser':
      return 'care:therapy';
    case 'dentist':
      return 'care:dentist';
    case 'soundness_check':
      return 'care:soundness_check';
    default:
      return 'care:other';
  }
}

/** The colour group of a row's category (`care:<kind>` folds into groups). */
export function colourGroup(category: string): string {
  return category.startsWith('care:') ? careColourGroup(category.slice(5)) : category;
}

export function entryColour(row: Pick<ReportRow, 'category' | 'colour'>): string {
  if (row.colour && /^#[0-9a-fA-F]{6}$/.test(row.colour)) return row.colour;
  return CATEGORY_COLOURS[colourGroup(row.category)] ?? CATEGORY_COLOURS['agenda:other']!;
}

export function toEntries(rows: readonly ReportRow[]): CalendarEntry[] {
  return rows.map((r) => ({
    key: r.key,
    dayKey: r.dayKey,
    time: r.time,
    label: r.activity,
    title: r.title,
    colour: entryColour(r),
    category: r.category,
    status: r.status,
    ref: r.ref,
  }));
}

/** The inclusive day range of the view around `anchorKey`. */
export function calendarPeriod(view: HorseCalendarView, anchorKey: string): { fromKey: string; toKey: string } {
  const a = parseCivilDayKey(anchorKey);
  if (!a) throw new Error(`invalid day: ${anchorKey}`);
  if (view === 'year') return { fromKey: `${a.year}-01-01`, toKey: `${a.year}-12-31` };
  const mm = String(a.month).padStart(2, '0');
  return { fromKey: `${a.year}-${mm}-01`, toKey: `${a.year}-${mm}-${String(daysInMonth(a.year, a.month)).padStart(2, '0')}` };
}

/** Moves the anchor one month / one year; lands on day 1 so short months never overflow. */
export function shiftAnchor(view: HorseCalendarView, anchorKey: string, delta: number): string {
  const a = parseCivilDayKey(anchorKey);
  if (!a) throw new Error(`invalid day: ${anchorKey}`);
  if (view === 'year') return `${a.year + delta}-01-01`;
  const index = a.year * 12 + (a.month - 1) + delta;
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  return `${year}-${String(month).padStart(2, '0')}-01`;
}

function byDay(entries: readonly CalendarEntry[]): Map<string, CalendarEntry[]> {
  const map = new Map<string, CalendarEntry[]>();
  for (const e of entries) {
    const list = map.get(e.dayKey);
    if (list) list.push(e);
    else map.set(e.dayKey, [e]);
  }
  return map;
}

/** Monday-first weeks covering the anchor's month; days outside it are `inMonth: false` and empty. */
export function monthGrid(anchorKey: string, entries: readonly CalendarEntry[]): MonthCell[][] {
  const { fromKey, toKey } = calendarPeriod('month', anchorKey);
  const first = parseCivilDayKey(fromKey)!;
  const index = byDay(entries);
  const weeks: MonthCell[][] = [];
  let cursor = startOfCivilWeek(first, 1);
  while (civilDayKey(cursor) <= toKey) {
    const week: MonthCell[] = [];
    for (let i = 0; i < 7; i++) {
      const key = civilDayKey(cursor);
      const inMonth = key >= fromKey && key <= toKey;
      week.push({ dayKey: key, day: cursor.day, inMonth, entries: inMonth ? (index.get(key) ?? []) : [] });
      cursor = addCivilDays(cursor, 1);
    }
    weeks.push(week);
  }
  return weeks;
}

export function yearSummary(anchorKey: string, entries: readonly CalendarEntry[]): YearMonth[] {
  const a = parseCivilDayKey(anchorKey);
  if (!a) throw new Error(`invalid day: ${anchorKey}`);
  const index = byDay(entries);
  const months: YearMonth[] = [];
  for (let month = 1; month <= 12; month++) {
    const first = { ...a, month, day: 1 };
    const offset = (civilWeekday(first) + 6) % 7;
    const days: YearDay[] = [];
    for (let day = 1; day <= daysInMonth(a.year, month); day++) {
      const key = civilDayKey({ ...first, day });
      const list = index.get(key) ?? [];
      days.push({ dayKey: key, count: list.length, colours: [...new Set(list.map((e) => e.colour))].slice(0, 3) });
    }
    months.push({ month, offset, days });
  }
  return months;
}

/** One legend line per colour actually in view, in first-seen order. */
export function legend(entries: readonly CalendarEntry[], groupLabel: (group: string) => string): Array<{ colour: string; label: string }> {
  const seen = new Map<string, string>();
  for (const e of entries) {
    if (seen.has(e.colour)) continue;
    // An activity-type colour is labelled by the type's own name.
    const isTypeColour = e.colour !== CATEGORY_COLOURS[colourGroup(e.category)];
    seen.set(e.colour, isTypeColour ? e.label : groupLabel(colourGroup(e.category)));
  }
  return [...seen].map(([colour, label]) => ({ colour, label }));
}
