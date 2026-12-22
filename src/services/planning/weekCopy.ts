/**
 * MIRRORED FROM THE MOBILE REPO — do not edit here.
 * Vendored from the mobile repo, commit f845dac, do not edit here.
 *
 * Source: horsepowr/src/services/planning/weekCopy.ts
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
 * PURE: plan the copy of one week's items to the next week.
 *
 * Only one-off items are copied: a recurring series already repeats, and
 * copying its occurrences would double them. Cancelled and deleted items are
 * not copied. The copy is a fresh plan — status planned, no not-done reason —
 * at the same LOCAL time 7 civil days later (correct across a DST change).
 */

import type { CalendarEvent } from '@/types/calendar';
import { addCivilDays, civilDayKey } from '@/services/time/civilDate';
import { utcToZonedCivil, zonedCivilToUtcIso } from '@/services/time/timezone';
import type { CreateEventInput } from '@/services/calendar/createEventInput';

export interface WeekCopyPlan {
  creates: CreateEventInput[];
  skippedRecurring: number;
  skippedCancelled: number;
}

function shift(utcIso: string, timeZone: string, days: number): string {
  return zonedCivilToUtcIso(addCivilDays(utcToZonedCivil(utcIso, timeZone), days), timeZone);
}

/**
 * @param events masters whose start falls in the source week (any filter
 *   already applied by the caller), as read from the local mirror.
 * @param weekDayKeys the 7 day keys of the source week.
 */
export function planWeekCopy(events: readonly CalendarEvent[], weekDayKeys: readonly string[]): WeekCopyPlan {
  const inWeek = new Set(weekDayKeys);
  const plan: WeekCopyPlan = { creates: [], skippedRecurring: 0, skippedCancelled: 0 };
  for (const e of events) {
    if (e.deleted_at !== null) continue;
    if (!inWeek.has(civilDayKey(utcToZonedCivil(e.starts_at, e.timezone)))) continue;
    if (e.recurrence_rule !== null && e.recurrence_rule.trim().length > 0) {
      plan.skippedRecurring += 1;
      continue;
    }
    if (e.status === 'cancelled') {
      plan.skippedCancelled += 1;
      continue;
    }
    plan.creates.push({
      type: e.type,
      title: e.title,
      startsAt: shift(e.starts_at, e.timezone, 7),
      endsAt: e.ends_at === null ? null : shift(e.ends_at, e.timezone, 7),
      allDay: e.all_day,
      timeZone: e.timezone,
      horseId: e.horse_id,
      locationId: e.location_id,
      assigneeId: e.assignee_id,
      assigneePersonId: e.assignee_person_id ?? null,
      activityTypeId: e.activity_type_id ?? null,
      notes: e.notes,
      targets: e.targets,
      trainingType: e.training_type,
    });
  }
  return plan;
}
