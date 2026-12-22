/**
 * MIRRORED FROM THE MOBILE REPO — do not edit here.
 * Vendored from the mobile repo, commit f845dac, do not edit here.
 *
 * Source: horsepowr/src/types/people.ts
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
 * People without an app account, and the org's own activity types
 * (migrations 20261209000001/2). Field names are snake_case, matching the
 * columns, like the other agenda types.
 */

export const PERSON_ROLE_HINTS = ['rider', 'groom', 'instructor', 'other'] as const;
export type PersonRoleHint = (typeof PERSON_ROLE_HINTS)[number];

export interface Person {
  id: string;
  org_id: string;
  display_name: string;
  initials: string | null;
  role_hint: PersonRoleHint;
  /** The app account this person signs in with, once they have one. */
  profile_id: string | null;
  active: boolean;
}

export interface PersonInput {
  displayName: string;
  initials: string | null;
  roleHint: PersonRoleHint;
  profileId?: string | null;
}

export const ACTIVITY_KINDS = ['training', 'health', 'competition', 'other'] as const;
export type ActivityKind = (typeof ACTIVITY_KINDS)[number];

export interface ActivityType {
  id: string;
  org_id: string;
  kind: ActivityKind;
  name: string;
  /** '#RRGGBB' or null. */
  colour: string | null;
  sort: number;
  archived: boolean;
}

export interface ActivityTypeInput {
  kind: ActivityKind;
  name: string;
  colour: string | null;
  sort: number;
}
