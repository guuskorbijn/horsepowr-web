import type { Supa } from '@/lib/supabase/types';
import type { HorseRow, HorseSex } from '@/types/db';
import { unwrap, unwrapMaybe } from '@/data/errors';

export interface ListHorsesOptions {
  locationId?: string | null;
  activeOnly?: boolean;
  /** Leave out archived horses (v0.5: stopped training for good). */
  excludeArchived?: boolean;
}

/** Lists horses in an org (RLS-scoped), optionally filtered by location/active. */
export async function listHorses(
  supa: Supa,
  orgId: string,
  options: ListHorsesOptions = {},
): Promise<HorseRow[]> {
  let query = supa.from('horses').select('*').eq('org_id', orgId);
  if (options.locationId) query = query.eq('location_id', options.locationId);
  if (options.activeOnly) query = query.eq('active', true);
  if (options.excludeArchived) query = query.is('archived_at', null);
  query = query.order('name', { ascending: true });
  return unwrap(await query, 'listHorses');
}

export async function getHorse(supa: Supa, id: string): Promise<HorseRow | null> {
  return unwrapMaybe(
    await supa.from('horses').select('*').eq('id', id).maybeSingle(),
    'getHorse',
  );
}

export interface HorseInput {
  org_id: string;
  name: string;
  discipline: string | null;
  location_id: string | null;
  max_hr: number;
  active: boolean;
  date_of_birth?: string | null;
  sex?: HorseSex | null;
  breed?: string | null;
  level?: string | null;
  height_cm?: number | null;
  weight_kg?: number | null;
  chip_number?: string | null;
  photo_url?: string | null;
  // Master data (20261209000005): registration and pedigree.
  registered_name?: string | null;
  fei_id?: string | null;
  colour?: string | null;
  studbook?: string | null;
  studbook_number?: string | null;
  ueln?: string | null;
  sire?: string | null;
  dam?: string | null;
  dam_sire?: string | null;
}

/** Creates a horse under RLS (trainer write only). Returns the new row. */
export async function createHorse(supa: Supa, input: HorseInput): Promise<HorseRow> {
  const rows = unwrap(await supa.from('horses').insert(input).select('*'), 'createHorse');
  const created = rows[0];
  if (!created) throw new Error('Could not create the horse. You may not have edit access.');
  return created;
}

/** Updates an existing horse (RLS trainer write). Returns the updated row. */
export async function updateHorse(
  supa: Supa,
  id: string,
  patch: Partial<Omit<HorseInput, 'org_id'>>,
): Promise<HorseRow> {
  const rows = unwrap(
    await supa.from('horses').update(patch).eq('id', id).select('*'),
    'updateHorse',
  );
  const updated = rows[0];
  if (!updated) throw new Error('Could not save the horse. You may not have edit access.');
  return updated;
}

/**
 * v0.5: archive = stopped training for good. Archived implies inactive (DB
 * CHECK horses_archived_inactive); inactive (rehab) does NOT imply archived.
 * An explicit trainer action (RLS horses_update), never derived from `active`.
 */
export async function archiveHorse(supa: Supa, id: string, nowIso: string = new Date().toISOString()): Promise<HorseRow> {
  return updateHorseRow(supa, id, { active: false, archived_at: nowIso }, 'archiveHorse');
}

/** Unarchive: clears archived_at; `activate` chooses back in work or still inactive. */
export async function unarchiveHorse(supa: Supa, id: string, activate: boolean): Promise<HorseRow> {
  return updateHorseRow(supa, id, { archived_at: null, active: activate }, 'unarchiveHorse');
}

async function updateHorseRow(
  supa: Supa,
  id: string,
  patch: { active: boolean; archived_at: string | null },
  context: string,
): Promise<HorseRow> {
  const rows = unwrap(await supa.from('horses').update(patch).eq('id', id).select('*'), context);
  const updated = rows[0];
  if (!updated) throw new Error(`${context}: no row updated (no edit access?)`);
  return updated;
}
