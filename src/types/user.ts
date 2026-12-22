/**
 * MIRRORED FROM THE MOBILE REPO — do not edit here.
 * Vendored from the mobile repo, commit f845dac, do not edit here.
 *
 * Source: horsepowr/src/types/user.ts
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
 * The account roles (Postgres enum `user_role`).
 * - trainer: everything, incl. managing horses, people, contacts and invites
 * - staff:   a rider or groom — daily work: record sessions, agenda outcome,
 *            health & care incl. medication, documents (requirements v0.3)
 * - owner:   read-only, own horses only (RLS: can_see_horse)
 * - vet:     read-only, every horse of the org
 */
export type UserRole = 'trainer' | 'staff' | 'owner' | 'vet';

export const USER_ROLES: readonly UserRole[] = ['trainer', 'staff', 'owner', 'vet'];
