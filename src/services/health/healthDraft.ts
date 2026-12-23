import type { EventWriteInput } from '@/data/calendarRepository';
import type { HealthRecordInput } from '@/data/healthRecordRepository';
import { intervalToRule } from '@/services/calendar/recurrenceService';
import { recurringCareType } from '@/services/health/healthTimeline';
import { deriveValidUntil } from '@/services/health/vaccinationValidity';
import { parseCivilDayKey } from '@/services/time/civilDate';
import { zonedCivilToUtcIso } from '@/services/time/timezone';
import type { HealthRecordRow } from '@/types/db';
import type {
  HealthRecordKind,
  MedicationRoute,
  SoundnessLeg,
  SoundnessStatus,
} from '@/types/health';

/**
 * PURE: the health & care form on the web — draft, validation and the row it
 * writes. The rules mirror the app's `healthRecordService` (and the DB CHECKs
 * behind them), so a record that saves on the phone saves here and vice versa.
 */

export const DOSE_MAX = 60;
export const PRODUCT_MAX = 160;
export const EXTERNAL_URL_MAX = 500;
const HTTPS_URL = /^https:\/\/\S+$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export interface HealthDraft {
  kind: HealthRecordKind;
  occurredOn: string;
  title: string;
  body: string;
  validUntil: string;
  /** True once the user typed a date, so a kind/date change stops suggesting one. */
  validUntilTouched: boolean;
  addReminder: boolean;
  done: boolean;
  medicationProduct: string;
  dose: string;
  route: MedicationRoute | '';
  performedByPersonId: string;
  performedByContactId: string;
  soundnessStatus: SoundnessStatus | '';
  soundnessLeg: SoundnessLeg | '';
  externalUrl: string;
  /** Weeks between visits for recurring care; '' = no repeat. New records only. */
  repeatWeeks: string;
}

export type HealthDraftProblem =
  | 'title'
  | 'date'
  | 'validUntil'
  | 'range'
  | 'dose'
  | 'product'
  | 'performer'
  | 'soundness'
  | 'url'
  | 'repeat';

export function newHealthDraft(today: string): HealthDraft {
  return {
    kind: 'vaccination',
    occurredOn: today,
    title: '',
    body: '',
    validUntil: '',
    validUntilTouched: false,
    addReminder: true,
    done: true,
    medicationProduct: '',
    dose: '',
    route: '',
    performedByPersonId: '',
    performedByContactId: '',
    soundnessStatus: '',
    soundnessLeg: '',
    externalUrl: '',
    repeatWeeks: '',
  };
}

export function draftFromRecord(r: HealthRecordRow): HealthDraft {
  return {
    kind: r.kind,
    occurredOn: r.occurred_on,
    title: r.title,
    body: r.body ?? '',
    validUntil: r.valid_until ?? '',
    validUntilTouched: true,
    addReminder: false,
    done: r.done ?? true,
    medicationProduct: r.medication_product ?? '',
    dose: r.dose ?? '',
    route: r.route ?? '',
    performedByPersonId: r.performed_by_person_id ?? '',
    performedByContactId: r.performed_by_contact_id ?? '',
    soundnessStatus: r.soundness_status ?? '',
    soundnessLeg: r.soundness_leg ?? '',
    externalUrl: r.external_url ?? '',
    repeatWeeks: '',
  };
}

/**
 * Applies a kind or date change and, while the user has not set "valid until"
 * themselves, re-suggests it from the vaccination rule (empty when the kind
 * does not expire).
 */
export function withSuggestedValidity(draft: HealthDraft): HealthDraft {
  if (draft.validUntilTouched) return draft;
  return { ...draft, validUntil: deriveValidUntil(draft.kind, draft.occurredOn) ?? '' };
}

export function isValiditySuggested(draft: HealthDraft): boolean {
  return !draft.validUntilTouched && draft.validUntil !== '';
}

function parseRepeat(value: string): number | null | 'invalid' {
  if (value.trim() === '') return null;
  if (!/^\d+$/.test(value.trim())) return 'invalid';
  const n = Number(value.trim());
  return n >= 1 && n <= 365 ? n : 'invalid';
}

export function validateHealthDraft(draft: HealthDraft): HealthDraftProblem[] {
  const problems: HealthDraftProblem[] = [];
  if (draft.title.trim().length === 0) problems.push('title');
  if (!DAY.test(draft.occurredOn)) problems.push('date');
  if (draft.validUntil !== '' && !DAY.test(draft.validUntil)) problems.push('validUntil');
  if (draft.validUntil !== '' && DAY.test(draft.validUntil) && DAY.test(draft.occurredOn) && draft.validUntil < draft.occurredOn) {
    problems.push('range');
  }
  if (draft.kind === 'medication' && draft.dose.trim().length > DOSE_MAX) problems.push('dose');
  if (draft.kind === 'medication' && draft.medicationProduct.trim().length > PRODUCT_MAX) problems.push('product');
  if (draft.performedByPersonId !== '' && draft.performedByContactId !== '') problems.push('performer');
  if (draft.kind === 'soundness_check' && draft.soundnessStatus === '') problems.push('soundness');
  const url = draft.externalUrl.trim();
  if (url.length > 0 && (!HTTPS_URL.test(url) || url.length > EXTERNAL_URL_MAX)) problems.push('url');
  if (recurringCareType(draft.kind) !== null && parseRepeat(draft.repeatWeeks) === 'invalid') problems.push('repeat');
  return problems;
}

const blankToNull = (v: string): string | null => (v.trim() === '' ? null : v.trim());

/**
 * The row written. Medication details only on a medication record, soundness
 * details only on a soundness check, a leg only when the horse is not sound
 * (DB checks) — the same normalisation as the app.
 */
export function healthInputFromDraft(draft: HealthDraft): HealthRecordInput {
  const medication = draft.kind === 'medication';
  const soundness = draft.kind === 'soundness_check';
  const status = soundness && draft.soundnessStatus !== '' ? draft.soundnessStatus : null;
  return {
    kind: draft.kind,
    occurred_on: draft.occurredOn,
    title: draft.title.trim(),
    body: blankToNull(draft.body),
    valid_until: draft.validUntil === '' ? null : draft.validUntil,
    medication_product: medication ? blankToNull(draft.medicationProduct) : null,
    dose: medication ? blankToNull(draft.dose) : null,
    route: medication && draft.route !== '' ? draft.route : null,
    performed_by_person_id: draft.performedByPersonId === '' ? null : draft.performedByPersonId,
    performed_by_contact_id: draft.performedByContactId === '' ? null : draft.performedByContactId,
    done: draft.done,
    soundness_status: status,
    soundness_leg: status !== null && status !== 'sound' && draft.soundnessLeg !== '' ? draft.soundnessLeg : null,
    external_url: blankToNull(draft.externalUrl),
  };
}

/**
 * Recurring care (farrier every N weeks, …) is planned as a recurring all-day
 * agenda item from the record's date, in the horse's zone — the existing
 * recurrence engine, no second schedule. Null when the kind does not recur or
 * no repeat was asked for.
 */
export function recurringCareEvent(
  draft: HealthDraft,
  ctx: { horseId: string; timeZone: string },
): EventWriteInput | null {
  const type = recurringCareType(draft.kind);
  const every = parseRepeat(draft.repeatWeeks);
  if (type === null || every === null || every === 'invalid') return null;
  const rule = intervalToRule({ unit: 'week', every });
  const day = parseCivilDayKey(draft.occurredOn);
  if (rule === null || day === null) return null;
  return {
    type,
    title: draft.title.trim().slice(0, 160),
    notes: null,
    starts_at: zonedCivilToUtcIso(day, ctx.timeZone),
    ends_at: null,
    all_day: true,
    timezone: ctx.timeZone,
    horse_id: ctx.horseId,
    location_id: null,
    assignee_id: null,
    targets: null,
    training_type: null,
    recurrence_rule: rule,
  };
}
