/**
 * MIRRORED FROM THE MOBILE REPO — do not edit here.
 * Vendored from the mobile repo, commit f845dac, do not edit here.
 *
 * Source: horsepowr/src/services/health/healthTimeline.ts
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
 * PURE: grouping and filtering of a horse's health & care timeline.
 */

import type { CalendarEventType } from '@/types/calendar';
import type { HealthRecord, HealthRecordKind } from '@/types/health';

export const HEALTH_GROUPS = ['all', 'medication', 'hoof', 'vet', 'vaccination', 'care', 'documents', 'notes'] as const;
export type HealthGroup = (typeof HEALTH_GROUPS)[number];

const GROUP_OF: Readonly<Record<HealthRecordKind, Exclude<HealthGroup, 'all'>>> = {
  medication: 'medication',
  farrier: 'hoof',
  vet: 'vet',
  vet_check: 'vet',
  dentist: 'vet',
  dental: 'vet',
  physio: 'vet',
  osteopath: 'vet',
  vaccination: 'vaccination',
  vaccination_influenza: 'vaccination',
  vaccination_ehv: 'vaccination',
  deworming: 'vaccination',
  laser: 'care',
  nebulising: 'care',
  bandage: 'care',
  medicine_wash: 'care',
  clipping: 'care',
  fei_passport: 'documents',
  soundness_check: 'vet',
  note: 'notes',
  injury: 'notes',
  treatment: 'notes',
  other: 'notes',
};

export function groupOfKind(kind: HealthRecordKind): Exclude<HealthGroup, 'all'> {
  return GROUP_OF[kind];
}

/** Records of a group, newest first (the repository already orders; this keeps it stable). */
export function filterTimeline(records: readonly HealthRecord[], group: HealthGroup): HealthRecord[] {
  const kept = group === 'all' ? [...records] : records.filter((r) => GROUP_OF[r.kind] === group);
  return kept.sort((a, b) => b.occurred_on.localeCompare(a.occurred_on) || b.created_at.localeCompare(a.created_at));
}

/** Groups that actually have records, so the filter row never offers an empty choice. */
export function groupsPresent(records: readonly HealthRecord[]): HealthGroup[] {
  const present = new Set(records.map((r) => GROUP_OF[r.kind]));
  return HEALTH_GROUPS.filter((g) => g === 'all' || present.has(g));
}

/** Kinds whose visits recur on a schedule (farrier every N weeks, …) and the agenda type they plan as. */
const RECURRING_CARE: Partial<Record<HealthRecordKind, CalendarEventType>> = {
  farrier: 'farrier',
  vet_check: 'vet',
  dentist: 'vet',
  physio: 'physio',
  osteopath: 'physio',
  deworming: 'other',
  vaccination_influenza: 'vet',
  vaccination_ehv: 'vet',
  clipping: 'other',
};

/** The agenda type a recurring care visit is planned as, or null when the kind does not recur. */
export function recurringCareType(kind: HealthRecordKind): CalendarEventType | null {
  return RECURRING_CARE[kind] ?? null;
}
