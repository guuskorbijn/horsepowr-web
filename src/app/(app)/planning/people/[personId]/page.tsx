import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { ErrorState } from '@/components/ui/states';
import { RiderBoardScreen } from '@/components/planning/RiderBoardScreen';
import { getServerSupabase } from '@/lib/supabase/server';
import { requireSessionContext } from '@/lib/session';
import { getReaderTimeZone } from '@/lib/readerTimeZone.server';
import { getServerT } from '@/i18n/server';
import { log } from '@/lib/log';
import { loadPlanningWeek, type PlanningPayload } from '@/services/planning/planningLoader';
import type { Person } from '@/types/people';

type LoadResult =
  | { status: 'ok'; payload: PlanningPayload; person: Person; canEdit: boolean }
  | { status: 'not-found' }
  | { status: 'error' };

async function load(personId: string, week: string | null): Promise<LoadResult> {
  const ctx = await requireSessionContext();
  if (!ctx.org) return { status: 'not-found' };
  try {
    const [supa, reader] = await Promise.all([getServerSupabase(), getReaderTimeZone()]);
    const payload = await loadPlanningWeek(supa, {
      orgId: ctx.org.id, weekDayKey: week, readerTimeZone: reader.timeZone, nowIso: new Date().toISOString(),
    });
    const person = payload.people.find((p) => p.id === personId);
    if (!person) return { status: 'not-found' };
    return { status: 'ok', payload, person, canEdit: ctx.capabilities.canEdit };
  } catch (err: unknown) {
    log.error('rider board: could not load', { error: err instanceof Error ? err.message : String(err) });
    return { status: 'error' };
  }
}

/** One person's week: horses, what and when, with done / not done. */
export default async function RiderBoardPage({
  params,
  searchParams,
}: {
  params: Promise<{ personId: string }>;
  searchParams: Promise<{ week?: string }>;
}) {
  const [{ personId }, query] = await Promise.all([params, searchParams]);
  const [result, t] = await Promise.all([load(personId, query.week ?? null), getServerT()]);
  if (result.status === 'not-found') notFound();
  return (
    <>
      <Link href="/planning/people" className="mb-4 inline-flex items-center gap-1.5 text-[13px] text-text-secondary hover:text-text-primary">
        <ArrowLeft size={15} /> {t('planning.tabPeople')}
      </Link>
      {result.status === 'error' ? (
        <ErrorState description={t('planning.errorLoad')} />
      ) : (
        <>
          <PageHeader title={result.person.display_name} description={t(`planning.role.${result.person.role_hint}`)} />
          <RiderBoardScreen payload={result.payload} person={result.person} canEdit={result.canEdit} />
        </>
      )}
    </>
  );
}
