import { PageHeader } from '@/components/ui/PageHeader';
import { ErrorState, EmptyState } from '@/components/ui/states';
import { HorseIcon } from '@/components/icons/HorseIcon';
import { ManagementView } from '@/components/manage/ManagementView';
import { getServerSupabase } from '@/lib/supabase/server';
import { requireSessionContext } from '@/lib/session';
import { listHorses } from '@/data/horseRepository';
import { listLocations } from '@/data/orgRepository';
import { getServerT } from '@/i18n/server';
import { loadTeam, type TeamData } from '@/services/team/teamLoader';
import type { HorseRow, LocationRow, UserRole } from '@/types/db';

type LoadResult =
  | {
      status: 'ok';
      orgId: string;
      horses: HorseRow[];
      locations: LocationRow[];
      canManage: boolean;
      isOwner: boolean;
      user: { name: string; email: string; role: UserRole };
      userId: string;
      /** Trainer only; null otherwise or when it cannot load. */
      team: TeamData | null;
    }
  | { status: 'no-org' }
  | { status: 'error' };

async function load(): Promise<LoadResult> {
  const ctx = await requireSessionContext();
  if (!ctx.org) return { status: 'no-org' };
  try {
    const supa = await getServerSupabase();
    const [horses, locations, team] = await Promise.all([
      listHorses(supa, ctx.org.id),
      listLocations(supa, ctx.org.id),
      ctx.capabilities.canManage ? loadTeam(supa, ctx.org.id) : Promise.resolve(null),
    ]);
    return {
      status: 'ok',
      orgId: ctx.org.id,
      horses,
      locations,
      canManage: ctx.capabilities.canManage,
      isOwner: ctx.capabilities.isOwner,
      user: { name: ctx.profile.name ?? ctx.email, email: ctx.email, role: ctx.role },
      userId: ctx.userId,
      team,
    };
  } catch {
    return { status: 'error' };
  }
}

export default async function HorsesPage() {
  const [result, t] = await Promise.all([load(), getServerT()]);

  return (
    <>
      <PageHeader
        title={t('horses.manageTitle')}
        description={
          result.status === 'ok' && result.isOwner ? t('roles.ownerNote') : t('horses.manageDescription')
        }
      />
      {result.status === 'error' ? (
        <ErrorState description={t('horses.errorLoad')} />
      ) : result.status === 'no-org' ? (
        <EmptyState icon={<HorseIcon size={28} />} title={t('horses.noOrg')} />
      ) : result.isOwner && result.horses.length === 0 ? (
        <EmptyState
          icon={<HorseIcon size={28} />}
          title={t('roles.ownerNoHorsesTitle')}
          description={t('roles.ownerNoHorsesDescription')}
        />
      ) : (
        <ManagementView
          orgId={result.orgId}
          initialHorses={result.horses}
          initialLocations={result.locations}
          canManage={result.canManage}
          currentUser={result.user}
          userId={result.userId}
          team={result.team}
        />
      )}
    </>
  );
}
