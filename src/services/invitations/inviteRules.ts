/**
 * MIRRORED FROM THE MOBILE REPO — do not edit here.
 * Vendored from the mobile repo, commit 006d8a1, do not edit here.
 *
 * Source: horsepowr/src/services/invitations/inviteRules.ts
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

import type { InvitableRole } from '@/types/invitation';

/**
 * PURE invitation rules, shared by the app's invitationService and (mirrored)
 * the web's Team page, so both refuse the same invites and share the same
 * code text. The database (invitations_write, 20261210000002) is the gate.
 */

/** Roles an invite can grant (v0.3: every role). */
export const INVITABLE_ROLES: readonly InvitableRole[] = ['trainer', 'staff', 'owner', 'vet'];

export class InvitationValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvitationValidationError';
  }
}

// Deliberately simple — catches the shape mistakes someone might actually
// type (missing @, missing domain), not full RFC 5322. Supabase's own signup
// flow is the final validator; this only stops an obviously-bad address from
// ever reaching the invitations table.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateEmail(email: string): string {
  const trimmed = email.trim();
  if (trimmed.length === 0 || !EMAIL_PATTERN.test(trimmed)) {
    throw new InvitationValidationError(`"${email}" is not a valid email address.`);
  }
  return trimmed;
}

/**
 * An owner invite must name its owner-contact; no other role may carry one.
 * Returns the contact id to store (null for non-owner roles).
 */
export function invitationContact(role: InvitableRole, contactId: string | null): string | null {
  if (role === 'owner') {
    if (contactId === null || contactId.trim() === '') {
      throw new InvitationValidationError('An owner invite must be linked to an owner contact.');
    }
    return contactId;
  }
  if (contactId !== null) {
    throw new InvitationValidationError('Only an owner invite can be linked to a contact.');
  }
  return null;
}

/**
 * The text a trainer shares with the invitee (WhatsApp, mail, …). HorsePowr
 * sends no e-mail itself: the invitee signs up with the invited address and
 * pastes this code on the setup screen ("Join with an invitation").
 * `template` is the localised copy with {email}, {role} and {code}.
 */
export function inviteShareText(
  template: string,
  invitation: { id: string; email: string },
  roleLabel: string,
): string {
  return template
    .split('{email}').join(invitation.email)
    .split('{role}').join(roleLabel)
    .split('{code}').join(invitation.id);
}
