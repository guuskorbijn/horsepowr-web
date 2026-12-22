/**
 * MIRRORED FROM THE MOBILE REPO — do not edit here.
 * Vendored from the mobile repo, commit f845dac, do not edit here.
 *
 * Source: horsepowr/src/types/health.ts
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
 * Health notes and contacts (migration 20261126000003).
 *
 * Health records are what the STABLE writes down — a vaccination and its
 * expiry, a deworming, a note after the vet — and are shown verbatim. They
 * are not a medical record and HorsePowr never interprets them.
 */

/** The kinds offered when a record is entered by hand in the app today. */
export const HEALTH_RECORD_KINDS = [
  'note',
  'vaccination',
  'deworming',
  'injury',
  'treatment',
  'dental',
  'other',
] as const;

/**
 * Care kinds added for Equicty parity (20261209000004). Written by the importer
 * now; the health UI picks them up in the UI phase.
 */
export const CARE_RECORD_KINDS = [
  'medication',
  'laser',
  'nebulising',
  'bandage',
  'medicine_wash',
  'farrier',
  'vet',
  'vet_check',
  'physio',
  'osteopath',
  'dentist',
  'vaccination_influenza',
  'vaccination_ehv',
  'clipping',
  'fei_passport',
  // v0.3: weekly soundness check (Monday trot-up), 20261210000004.
  'soundness_check',
] as const;

export const ALL_HEALTH_RECORD_KINDS = [...HEALTH_RECORD_KINDS, ...CARE_RECORD_KINDS] as const;
export type HealthRecordKind = (typeof ALL_HEALTH_RECORD_KINDS)[number];

export const MEDICATION_ROUTES = ['iv', 'im', 'oral', 'sc', 'topical', 'inhaled', 'other'] as const;
export type MedicationRoute = (typeof MEDICATION_ROUTES)[number];

export const SOUNDNESS_STATUSES = ['sound', 'slight_irregularity', 'lame'] as const;
export type SoundnessStatus = (typeof SOUNDNESS_STATUSES)[number];
export const SOUNDNESS_LEGS = ['lf', 'rf', 'lh', 'rh'] as const;
export type SoundnessLeg = (typeof SOUNDNESS_LEGS)[number];

export type HealthRecordSource = 'app' | 'equicty';

export interface HealthRecord {
  id: string;
  org_id: string;
  horse_id: string;
  kind: HealthRecordKind;
  /** YYYY-MM-DD */
  occurred_on: string;
  title: string;
  body: string | null;
  /** YYYY-MM-DD, a vaccination's expiry; null when it does not expire. */
  valid_until: string | null;
  created_at: string;
  updated_at: string;
  // 20261209000004/6 — optional so a remote without the migration still reads.
  medication_product?: string | null;
  dose?: string | null;
  route?: MedicationRoute | null;
  performed_by_person_id?: string | null;
  performed_by_contact_id?: string | null;
  /** False = planned / not carried out yet. Missing means done (the default). */
  done?: boolean;
  source?: HealthRecordSource;
  external_hash?: string | null;
  // 20261210000004 — soundness check.
  soundness_status?: SoundnessStatus | null;
  soundness_leg?: SoundnessLeg | null;
  /** A Sleip (or other) share link, https only. */
  external_url?: string | null;
}

export interface HealthRecordInput {
  horseId: string;
  kind: HealthRecordKind;
  occurredOn: string;
  title: string;
  body: string | null;
  validUntil: string | null;
  medicationProduct?: string | null;
  dose?: string | null;
  route?: MedicationRoute | null;
  performedByPersonId?: string | null;
  performedByContactId?: string | null;
  done?: boolean;
  soundnessStatus?: SoundnessStatus | null;
  soundnessLeg?: SoundnessLeg | null;
  externalUrl?: string | null;
}

export const CONTACT_ROLES = ['owner', 'vet', 'farrier', 'physio', 'osteopath', 'rider', 'other'] as const;
export type ContactRole = (typeof CONTACT_ROLES)[number];

export interface Contact {
  id: string;
  name: string;
  role: ContactRole;
  company: string | null;
  phone: string | null;
  email: string | null;
}
