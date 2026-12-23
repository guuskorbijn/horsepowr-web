/**
 * MIRRORED FROM THE MOBILE REPO — do not edit here.
 * Vendored from the mobile repo, commit 006d8a1, do not edit here.
 *
 * Source: horsepowr/src/types/invitation.ts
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

import type { UserRole } from './user';

/**
 * Roles the in-app invite UI can grant (v0.3: every role). An OWNER invite
 * must name the owner-contact the account becomes (`contact_id`), so the
 * owner sees exactly the horses that contact is linked to; every other role
 * must not carry one (also enforced by RLS, 20261210000002).
 */
export type InvitableRole = 'trainer' | 'staff' | 'vet' | 'owner';

export type InvitationStatus = 'pending' | 'accepted' | 'revoked';

export interface Invitation {
  id: string;
  org_id: string;
  email: string;
  role: UserRole;
  status: InvitationStatus;
  invited_by: string | null;
  created_at: string;
  accepted_at: string | null;
  /** Owner invites: the owner-contact this account becomes. */
  contact_id: string | null;
}
