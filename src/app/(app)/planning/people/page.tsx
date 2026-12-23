import Link from 'next/link';
import { Users } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { PlanningTabs } from '@/components/planning/PlanningTabs';
import { getServerSupabase } from '@/lib/supabase/server';
import { requireSessionContext } from '@/lib/session';
import { getReaderTimeZone } from '@/lib/readerTimeZone.server';
import { getServerT } from '@/i18n/server';
import { log } from '@/lib/log';
import { loadPlanningWeek } from '@/services/planning/planningLoader';
import { peopleCounts, type PersonCounts } from '@/services/planning/riderBoard';

type LoadResult = { status: 'ok'; counts: PersonCounts[] } | { status: 'no-org' } | { status: 'error' };

async function load(week: string | null): Promise<LoadResult> {
  const ctx = await requireSessionContext();
  if (!ctx.org) return { status: 'no-org' };
  try {
    const [supa, reader] = await Promise.all([getServerSupabase(), getReaderTimeZone()]);
    const payload = await loadPlanningWeek(supa, {
      orgId: ctx.org.id, weekDayKey: week, readerTimeZone: reader.timeZone, nowIso: new Date().toISOString(),
    });
    return { status: 'ok', counts: peopleCounts(payload.occurrences, payload.people, payload.days, payload.todayKey) };
  } catch (err: unknown) {
    log.error('planning people: could not load', { error: err instanceof Error ? err.message : String(err) });
    return { status: 'error' };
  }
}

/** Every active stable person with today's and this week's item counts. */
export default async function PlanningPeoplePage({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const params = await searchParams;
  const [result, t] = await Promise.all([load(params.week ?? null), getServerT()]);
  const suffix = params.week ? `?week=${params.week}` : '';
  return (
    <>
      <PageHeader title={t('planning.title')} description={t('planning.peopleDescription')} />
      <PlanningTabs active="people" week={params.week ?? null} />
      {result.status === 'error' ? (
        <ErrorState description={t('planning.errorLoad')} />
      ) : result.status === 'no-org' || result.counts.length === 0 ? (
        <EmptyState icon={<Users size={28} />} title={t('planning.noPeopleTitle')} description={t('planning.noPeopleDescription')} />
      ) : (
        <div className="overflow-hidden rounded-lg border border-line bg-surface">
          <table className="w-full text-[14px]">
            <thead>
              <tr className="text-left text-[13px] text-text-secondary">
                <th scope="col" className="border-b border-line px-4 py-2 font-medium">{t('planning.person')}</th>
                <th scope="col" className="border-b border-line px-4 py-2 font-medium">{t('planning.roleHint')}</th>
                <th scope="col" className="border-b border-line px-4 py-2 text-right font-medium">{t('planning.today')}</th>
                <th scope="col" className="border-b border-line px-4 py-2 text-right font-medium">{t('planning.thisWeek')}</th>
              </tr>
            </thead>
            <tbody>
              {result.counts.map(({ person, today, week }) => (
                <tr key={person.id}>
                  <td className="border-b border-line px-4 py-2.5">
                    <Link href={`/planning/people/${person.id}${suffix}`} className="font-medium text-text-primary hover:underline">{person.display_name}</Link>
                  </td>
                  <td className="border-b border-line px-4 py-2.5 text-text-secondary">{t(`planning.role.${person.role_hint}`)}</td>
                  <td className="tabular border-b border-line px-4 py-2.5 text-right">{today === 0 ? '—' : today}</td>
                  <td className="tabular border-b border-line px-4 py-2.5 text-right">{week === 0 ? '—' : week}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
