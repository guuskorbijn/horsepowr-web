import 'server-only';
import { getServerSupabase } from '@/lib/supabase/server';
import { requireSessionContext } from '@/lib/session';
import { getHorse } from '@/data/horseRepository';
import { log } from '@/lib/log';
import type { HorseRow } from '@/types/db';

export type OrgHorseResult = { status: 'ok'; horse: HorseRow } | { status: 'not-found' } | { status: 'error' };

/**
 * One horse of the caller's org, for a horse sub-page. RLS already hides
 * other stables' horses (and an owner's not-own ones); the org check makes a
 * policy regression a 404 rather than another stable's data.
 */
export async function loadOrgHorse(id: string, page: string): Promise<OrgHorseResult> {
  const ctx = await requireSessionContext();
  try {
    const horse = await getHorse(await getServerSupabase(), id);
    if (!horse || horse.org_id !== ctx.org?.id) return { status: 'not-found' };
    return { status: 'ok', horse };
  } catch (err: unknown) {
    log.error(`${page}: could not load horse`, { horseId: id, error: err instanceof Error ? err.message : String(err) });
    return { status: 'error' };
  }
}
