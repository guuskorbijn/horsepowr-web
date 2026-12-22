import { PageHeader } from '@/components/ui/PageHeader';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { ThemeSelector } from '@/components/settings/ThemeSelector';
import { LanguageSelector } from '@/components/settings/LanguageSelector';
import { StableLogoCard } from '@/components/manage/StableLogoCard';
import { PolarConnectionCard } from '@/components/settings/PolarConnectionCard';
import { requireSessionContext } from '@/lib/session';
import { getServerT } from '@/i18n/server';
import { TeamCard } from '@/components/settings/TeamCard';
import { getServerSupabase } from '@/lib/supabase/server';
import { listPendingInvitations } from '@/data/invitationRepository';
import { listContacts } from '@/data/contactRepository';
import { log } from '@/lib/log';
import type { InvitationRow } from '@/types/db';

/** Team data for a trainer; null for everyone else or when it cannot load. */
async function loadTeam(orgId: string): Promise<{
  invitations: InvitationRow[];
  ownerContacts: Array<{ id: string; name: string }>;
} | null> {
  try {
    const supa = await getServerSupabase();
    const [invitations, contacts] = await Promise.all([listPendingInvitations(supa, orgId), listContacts(supa, orgId)]);
    return {
      invitations,
      ownerContacts: contacts.filter((c) => c.role === 'owner').map((c) => ({ id: c.id, name: c.name })),
    };
  } catch (err: unknown) {
    log.error('settings: team unavailable', { error: err instanceof Error ? err.message : String(err) });
    return null;
  }
}

export default async function SettingsPage() {
  const [t, ctx] = await Promise.all([getServerT(), requireSessionContext()]);
  const team = ctx.org && ctx.capabilities.canManage ? await loadTeam(ctx.org.id) : null;

  return (
    <>
      <PageHeader title={t('settings.title')} description={t('settings.description')} />
      <div className="max-w-xl space-y-6">
        <Card>
          <CardHeader title={t('settings.appearanceTitle')} subtitle={t('settings.appearanceSubtitle')} />
          <CardBody>
            <ThemeSelector />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t('settings.languageTitle')} subtitle={t('settings.languageSubtitle')} />
          <CardBody>
            <LanguageSelector />
          </CardBody>
        </Card>
        {/* Branding moved here from the horse list. Uploading a stable logo is
            a setting, and a horse page should be about horses. */}
        {ctx.org ? (
          <StableLogoCard
            orgId={ctx.org.id}
            canManage={ctx.capabilities.canManage}
            initialLogoUrl={ctx.org.logo_url}
          />
        ) : null}
        {ctx.org && team ? (
          <TeamCard
            orgId={ctx.org.id}
            userId={ctx.userId}
            invitations={team.invitations}
            ownerContacts={team.ownerContacts}
          />
        ) : null}
        <PolarConnectionCard canImport={ctx.capabilities.canImport} />
      </div>
    </>
  );
}
