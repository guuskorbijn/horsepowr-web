/**
 * MIRRORED FROM THE MOBILE REPO — do not edit here.
 * Vendored from the mobile repo, commit f845dac, do not edit here.
 *
 * Source: horsepowr/src/types/session.ts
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

import type { PlannedSnapshot } from '@/services/calendar/plannedSnapshot';
import type { NotDoneReason } from '@/types/calendar';

/** How the session went compared to its plan (v0.3 F8). */
export type PlanDeviation = 'as_planned' | 'adjusted' | 'replaced';
export const PLAN_DEVIATIONS: readonly PlanDeviation[] = ['as_planned', 'adjusted', 'replaced'];

/** What replaced the planned work. */
export type ReplacedBy = 'swimming' | 'hacking' | 'walker' | 'rest';
export const REPLACED_BY: readonly ReplacedBy[] = ['swimming', 'hacking', 'walker', 'rest'];

/**
 * Structured training type for a session (WP9 annotations). Lightweight enum
 * the analyst can filter on — NOT a medical or competition record.
 */
export type TrainingType =
  | 'dressage'
  | 'cross_country'
  | 'conditioning'
  | 'other';

/**
 * The training-type vocabulary, in the order the pickers show it.
 *
 * Lives with the type now that three places need it: the session annotations
 * form, the agenda's planned-training picker, and the guard below. The column
 * is plain text in Postgres on both `sessions` and `calendar_events` — the
 * vocabulary is enforced here, not by a DB enum, because two enums that could
 * drift apart would be worse than none.
 */
export const TRAINING_TYPES: readonly TrainingType[] = [
  'dressage',
  'cross_country',
  'conditioning',
  'other',
] as const;

/**
 * Narrows a stored string to the known vocabulary.
 *
 * Returns null for anything unrecognised rather than casting, so a value
 * written by an older build or a hand-edited row degrades to "no type" instead
 * of flowing through the app as a `TrainingType` it is not.
 */
export function asTrainingType(value: string | null): TrainingType | null {
  if (value === null) return null;
  return (TRAINING_TYPES as readonly string[]).includes(value)
    ? (value as TrainingType)
    : null;
}

export interface Session {
  id: string;
  horse_id: string;
  started_at: string;
  ended_at: string | null;
  notes: string | null;
  synced: boolean;
  created_at: string;

  // --- Structured annotations (WP9) -----------------------------------------
  // Per-session metadata that helps the analyst. The injury fields are
  // lightweight FLAGS, not a medical record (see REQUIREMENTS §3 out-of-scope).
  /** What kind of training this session was. */
  training_type: TrainingType | null;
  /** Free-text or short note on conditions (e.g. "indoor", "wet"). */
  environment: string | null;
  /** Human-readable place name (reverse-geocode is a later nicety). */
  location_name: string | null;
  /** Subjective physical condition, 1 (poor) – 5 (great). */
  physical_rating: number | null;
  /** Subjective mental/behaviour condition, 1 (poor) – 5 (great). */
  mental_rating: number | null;
  /** Flag: trainer noted a possible injury/soreness concern. */
  injury_concern: boolean;
  /** Flag: this session was part of injury recovery work. */
  injury_recovery: boolean;
  /** v0.3 F8: compared to the plan. Null = not stated. */
  plan_deviation: PlanDeviation | null;
  /** Only with plan_deviation 'replaced'. */
  replaced_by: ReplacedBy | null;
  /** Why it changed — the agenda's not-done vocabulary, one list for both. */
  deviation_reason: NotDoneReason | null;
  deviation_note: string | null;

  // --- Planned-training link (Phase 2) --------------------------------------
  /**
   * The planned training this session was started from, or null for an ad-hoc
   * session. Ad-hoc stays first-class: starting without a plan must keep
   * working exactly as before.
   */
  planned_event_id: string | null;
  /**
   * For a recurring plan, the ORIGINAL start of the occurrence this session
   * belongs to — the instant the recurrence expansion produced, before any
   * override moved it. That is the key `calendar_event_overrides` is keyed on,
   * so it is the only value that still resolves after the occurrence is
   * rescheduled. Null for a one-off plan and for an ad-hoc session.
   */
  planned_occurrence_start: string | null;
  /**
   * The plan AS IT WAS when this session started. Frozen rather than resolved
   * live so the comparison stays honest after a plan edit, survives the event
   * being deleted, and still works offline months later once the local
   * calendar mirror has evicted the event. See schemas/plannedSnapshot.
   */
  planned_targets_snapshot: PlannedSnapshot | null;
}

/**
 * The planned-link fields, defaulted. Spread into a new Session literal so
 * every construction site stays DRY and an ad-hoc session is explicit about
 * having no plan rather than accidentally omitting the fields.
 */
export const NO_PLANNED_LINK: PlannedLink = {
  planned_event_id: null,
  planned_occurrence_start: null,
  planned_targets_snapshot: null,
};

export type PlannedLink = Pick<
  Session,
  'planned_event_id' | 'planned_occurrence_start' | 'planned_targets_snapshot'
>;

/** The annotation fields of a session — used for partial updates and forms. */
export type SessionAnnotations = Pick<
  Session,
  | 'training_type'
  | 'environment'
  | 'location_name'
  | 'physical_rating'
  | 'mental_rating'
  | 'injury_concern'
  | 'injury_recovery'
  | 'plan_deviation'
  | 'replaced_by'
  | 'deviation_reason'
  | 'deviation_note'
>;

/**
 * Default (empty) annotations. Spread into a new Session literal so every
 * construction site stays DRY and no field is silently forgotten. Mirrors the
 * DB column defaults (nulls + false flags).
 */
export const EMPTY_SESSION_ANNOTATIONS: SessionAnnotations = {
  training_type: null,
  environment: null,
  location_name: null,
  physical_rating: null,
  mental_rating: null,
  injury_concern: false,
  injury_recovery: false,
  plan_deviation: null,
  replaced_by: null,
  deviation_reason: null,
  deviation_note: null,
};
