import Link from 'next/link';
import { ArrowLeft, FileUp } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { ImportFlow } from '@/components/import/ImportFlow';
import { getServerSupabase } from '@/lib/supabase/server';
import { requireSessionContext } from '@/lib/session';
import { listHorses } from '@/data/horseRepository';
import { listOrgProfiles } from '@/data/profileRepository';
import { listPendingInbox, type PolarInboxItem } from '@/data/polarRepository';
import { PolarInbox } from '@/components/import/PolarInbox';
import { getServerT } from '@/i18n/server';
import { log } from '@/lib/log';

type LoadResult =
  | {
      status: 'ok';
      horses: Array<{ id: string; name: string; maxHr: number }>;
      /** The inbox may file onto an archived horse (archive rides are history). */
      inboxHorses: Array<{ id: string; name: string }>;
      inbox: PolarInboxItem[];
      people: Array<{ id: string; label: string }>;
    }
  | { status: 'read-only' }
  | { status: 'error' };

async function load(archivedLabel: string): Promise<LoadResult> {
  const ctx = await requireSessionContext();
  if (!ctx.org || !ctx.capabilities.canImport) return { status: 'read-only' };
  try {
    const supa = await getServerSupabase();
    const [horses, inbox, profiles] = await Promise.all([
      listHorses(supa, ctx.org.id),
      // The Polar inbox is an extra, never a reason the file import fails.
      // Filing a ride from it updates polar_inbox: trainer-only (RLS).
      (ctx.capabilities.canManage ? listPendingInbox(supa) : Promise.resolve([] as PolarInboxItem[])).catch((err: unknown) => {
        log.error('import: polar inbox unavailable', { error: err instanceof Error ? err.message : String(err) });
        return [] as PolarInboxItem[];
      }),
      listOrgProfiles(supa, ctx.org.id),
    ]);
    return {
      status: 'ok',
      horses: horses
        .filter((h) => h.archived_at === null)
        .map((h) => ({ id: h.id, name: h.name, maxHr: h.max_hr })),
      inboxHorses: [...horses]
        .sort((a, b) => Number(a.archived_at !== null) - Number(b.archived_at !== null))
        .map((h) => ({ id: h.id, name: h.archived_at !== null ? `${h.name} (${archivedLabel})` : h.name })),
      inbox,
      people: profiles.map((p) => ({ id: p.id, label: p.name ?? p.email ?? p.id })),
    };
  } catch (err: unknown) {
    log.error('import: could not load horses', { error: err instanceof Error ? err.message : String(err) });
    return { status: 'error' };
  }
}

/**
 * Import a ride from a Polar Flow export (TCX, GPX, FIT, CSV), or file one
 * that arrived through the Polar link. Trainer-only, the
 * same split RLS enforces on sessions and measurements.
 */
export default async function ImportPage() {
  const t = await getServerT();
  const result = await load(t('horses.statusArchived'));
  return (
    <>
      <Link
        href="/sessions"
        className="mb-4 inline-flex min-h-11 items-center gap-1.5 text-[13px] text-text-secondary hover:text-text-primary"
      >
        <ArrowLeft size={15} /> {t('nav.sessions')}
      </Link>
      <PageHeader title={t('import.title')} description={t('import.description')} />
      {result.status === 'read-only' ? (
        <EmptyState icon={<FileUp size={28} />} title={t('import.title')} description={t('import.readOnly')} />
      ) : result.status === 'error' ? (
        <ErrorState description={t('sessionsPage.errorLoad')} />
      ) : (
        <>
          <PolarInbox items={result.inbox} horses={result.inboxHorses} people={result.people} />
          <ImportFlow horses={result.horses} />
        </>
      )}
    </>
  );
}
