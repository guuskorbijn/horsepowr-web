import type { Supa } from '@/lib/supabase/types';
import { listPendingInvitations } from '@/data/invitationRepository';
import { listContacts } from '@/data/contactRepository';
import { log } from '@/lib/log';
import type { InvitationRow } from '@/types/db';

export interface TeamData {
  invitations: InvitationRow[];
  ownerContacts: Array<{ id: string; name: string }>;
}

/** What the Team tab needs (trainer only); null when it cannot load — the tab says so. */
export async function loadTeam(supa: Supa, orgId: string): Promise<TeamData | null> {
  try {
    const [invitations, contacts] = await Promise.all([listPendingInvitations(supa, orgId), listContacts(supa, orgId)]);
    return {
      invitations,
      ownerContacts: contacts.filter((c) => c.role === 'owner').map((c) => ({ id: c.id, name: c.name })),
    };
  } catch (err: unknown) {
    log.error('team: unavailable', { error: err instanceof Error ? err.message : String(err) });
    return null;
  }
}
