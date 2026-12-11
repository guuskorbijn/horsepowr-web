import { Rows3 } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { PlanningBoardScreen } from '@/components/planning/PlanningBoardScreen';
import { PlanningTabs } from '@/components/planning/PlanningTabs';
import { getServerSupabase } from '@/lib/supabase/server';
import { requireSessionContext } from '@/lib/session';
import { getReaderTimeZone } from '@/lib/readerTimeZone.server';
import { getServerT } from '@/i18n/server';
import { log } from '@/lib/log';
import { loadPlanningWeek, type PlanningPayload } from '@/services/planning/planningLoader';

type LoadResult =
  | { status: 'ok'; payload: PlanningPayload; canEdit: boolean; orgId: string; userId: string; readerTimeZone: string }
  | { status: 'no-org' }
  | { status: 'error' };

async function load(week: string | null): Promise<LoadResult> {
  const ctx = await requireSessionContext();
  if (!ctx.org) return { status: 'no-org' };
  try {
    const [supa, reader] = await Promise.all([getServerSupabase(), getReaderTimeZone()]);
    const payload = await loadPlanningWeek(supa, {
      orgId: ctx.org.id,
      weekDayKey: week,
      readerTimeZone: reader.timeZone,
      nowIso: new Date().toISOString(),
    });
    return {
      status: 'ok',
      payload,
      canEdit: ctx.capabilities.canEdit,
      orgId: ctx.org.id,
      userId: ctx.userId,
      readerTimeZone: reader.timeZone,
    };
  } catch (err: unknown) {
    log.error('planning: could not load', { error: err instanceof Error ? err.message : String(err) });
    return { status: 'error' };
  }
}

/** The planning board: horses × days for one week. */
export default async function PlanningPage({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const params = await searchParams;
  const [result, t] = await Promise.all([load(params.week ?? null), getServerT()]);
  return (
    <>
      <PageHeader title={t('planning.title')} description={t('planning.description')} />
      <PlanningTabs active="board" week={params.week ?? null} />
      {result.status === 'error' ? (
        <ErrorState description={t('planning.errorLoad')} />
      ) : result.status === 'no-org' ? (
        <EmptyState icon={<Rows3 size={28} />} title={t('stable.emptyTitle')} description={t('stable.emptyDescription')} />
      ) : (
        <PlanningBoardScreen
          payload={result.payload}
          canEdit={result.canEdit}
          orgId={result.orgId}
          userId={result.userId}
          readerTimeZone={result.readerTimeZone}
        />
      )}
    </>
  );
}
