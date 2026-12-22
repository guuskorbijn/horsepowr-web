import type { Supa } from '@/lib/supabase/types';
import { unwrap, unwrapMaybe } from '@/data/errors';
import type { InvitationRow } from '@/types/db';
import type { InvitableRole } from '@/types/invitation';

/**
 * Org invitations, same calls as the app's invitationRepository. RLS
 * (`invitations_write`: org + trainer; owner invites need a same-org
 * owner-contact, 20261210000002) is the gate. HorsePowr sends no e-mail: the
 * trainer shares the code (the invitation id).
 */

export class DuplicateInvitationError extends Error {
  constructor(email: string) {
    super(`An invitation for ${email} is already pending.`);
    this.name = 'DuplicateInvitationError';
  }
}

const COLUMNS = 'id, org_id, email, role, status, invited_by, created_at, accepted_at, contact_id';

export async function listPendingInvitations(supa: Supa, orgId: string): Promise<InvitationRow[]> {
  return unwrap<InvitationRow[]>(
    await supa
      .from('invitations')
      .select(COLUMNS)
      .eq('org_id', orgId)
      .eq('status', 'pending')
      .order('created_at', { ascending: false }),
    'listPendingInvitations',
  );
}

/**
 * Creates a pending invite. The e-mail is normalised (trimmed, lower-cased)
 * for both the duplicate check and the insert, like the app.
 */
export async function createInvitation(
  supa: Supa,
  input: { orgId: string; invitedBy: string; email: string; role: InvitableRole; contactId: string | null },
): Promise<InvitationRow> {
  const email = input.email.trim().toLowerCase();
  const existing = unwrapMaybe<{ id: string }>(
    await supa
      .from('invitations')
      .select('id')
      .eq('org_id', input.orgId)
      .eq('email', email)
      .eq('status', 'pending')
      .maybeSingle(),
    'createInvitation.lookup',
  );
  if (existing !== null) throw new DuplicateInvitationError(email);
  return unwrap<InvitationRow>(
    await supa
      .from('invitations')
      .insert({
        org_id: input.orgId,
        email,
        role: input.role,
        status: 'pending',
        invited_by: input.invitedBy,
        contact_id: input.contactId,
      })
      .select(COLUMNS)
      .single(),
    'createInvitation',
  );
}

export async function revokeInvitation(supa: Supa, id: string): Promise<void> {
  unwrap(
    await supa.from('invitations').update({ status: 'revoked' }).eq('id', id).eq('status', 'pending').select('id'),
    'revokeInvitation',
  );
}
