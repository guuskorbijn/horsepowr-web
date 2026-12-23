/**
 * MIRRORED FROM THE MOBILE REPO — do not edit here.
 * Vendored from the mobile repo, commit 006d8a1, do not edit here.
 *
 * Source: horsepowr/src/services/auth/permissions.ts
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

import type { UserRole } from '@/types/user';

/**
 * What a role may do, written once. Screens and services ask THESE questions
 * instead of comparing to 'trainer', so adding a role (v0.3: `staff`) is one
 * edit here. RLS enforces the same split server-side (is_staff(),
 * can_see_horse() — migrations 20261210000001/02); this only decides which
 * affordances to show and lets services refuse early.
 */

type MaybeRole = UserRole | null | undefined;

/** Horses, people, contacts, activity types, locations, invites, org settings. */
export function canManageStable(role: MaybeRole): boolean {
  return role === 'trainer';
}

/** Record sessions, agenda edits + outcome, health & care incl. medication, documents. */
export function canDoDailyWork(role: MaybeRole): boolean {
  return role === 'trainer' || role === 'staff';
}

/** Owners see only their own horses (enforced by RLS; the UI adapts copy). */
export function isOwnerRole(role: MaybeRole): boolean {
  return role === 'owner';
}

/** Accounts that can be assigned agenda items. */
export function isAssignableRole(role: MaybeRole): boolean {
  return canDoDailyWork(role);
}

/**
 * Which home the Today tab opens on. Derived from the questions above so a
 * screen never compares role strings:
 * - `stable`  — trainer: the whole day, unchanged (the reference screen)
 * - `myDay`   — staff: their own rides and care first
 * - `myHorses`— owner: only the horses linked to them
 * - `health`  — vet (read-only, whole org): what is due or expired
 */
export type RoleHome = 'stable' | 'myDay' | 'myHorses' | 'health';

export function roleHome(role: MaybeRole): RoleHome {
  if (canManageStable(role)) return 'stable';
  if (canDoDailyWork(role)) return 'myDay';
  if (isOwnerRole(role)) return 'myHorses';
  if (role === 'vet') return 'health';
  return 'stable';
}
