import { MASTER_DATA_FIELDS, normaliseMasterData, type MasterDataField, type MasterDataValues } from '@/services/horse/masterData';
import type { ContactRow, HorseContactRow, HorseRow } from '@/types/db';

/**
 * PURE: the web side of horse master data + owners. Field order, limits and
 * trimming come from the mirrored `masterData`; this only maps them to the
 * `horses` columns and works out which owner links change.
 */

export const MASTER_DATA_COLUMN: Readonly<Record<MasterDataField, keyof HorseRow>> = {
  registeredName: 'registered_name',
  feiId: 'fei_id',
  ueln: 'ueln',
  studbook: 'studbook',
  studbookNumber: 'studbook_number',
  colour: 'colour',
  sire: 'sire',
  dam: 'dam',
  damSire: 'dam_sire',
};

export type MasterDataColumns = {
  registered_name: string | null;
  fei_id: string | null;
  ueln: string | null;
  studbook: string | null;
  studbook_number: string | null;
  colour: string | null;
  sire: string | null;
  dam: string | null;
  dam_sire: string | null;
};

export function masterDataFromRow(row: HorseRow): MasterDataValues {
  return Object.fromEntries(
    MASTER_DATA_FIELDS.map(({ field }) => {
      const value = row[MASTER_DATA_COLUMN[field]];
      return [field, typeof value === 'string' && value !== '' ? value : null];
    }),
  ) as MasterDataValues;
}

/** The `horses` patch: trimmed, blank → null, clipped; identifiers upper-case. */
export function masterDataPatch(raw: Partial<Record<MasterDataField, string | null>>): MasterDataColumns {
  const values = normaliseMasterData(raw);
  const patch: Record<string, string | null> = {};
  for (const { field, identifier } of MASTER_DATA_FIELDS) {
    const v = values[field];
    patch[MASTER_DATA_COLUMN[field]] = v !== null && identifier ? v.toUpperCase() : v;
  }
  return patch as MasterDataColumns;
}

/** Owner contacts (role owner) linked to this horse, by name. */
export function ownersOf(horseId: string, contacts: readonly ContactRow[], links: readonly HorseContactRow[]): ContactRow[] {
  const linked = new Set(links.filter((l) => l.horse_id === horseId).map((l) => l.contact_id));
  return contacts.filter((c) => c.role === 'owner' && linked.has(c.id)).sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Which owner links to add and remove. Only OWNER links are touched: a vet or
 * farrier linked to the horse is never in `current`, so it is never removed.
 */
export function ownerLinkDiff(current: readonly string[], next: readonly string[]): { link: string[]; unlink: string[] } {
  const now = new Set(current);
  const want = new Set(next);
  return {
    link: [...want].filter((id) => !now.has(id)),
    unlink: [...now].filter((id) => !want.has(id)),
  };
}

/** The horse's owners after a save: the picked owner contacts, by name. */
export function ownersByIds(ownerContacts: readonly ContactRow[], ids: readonly string[]): ContactRow[] {
  const want = new Set(ids);
  return ownerContacts.filter((c) => want.has(c.id)).sort((a, b) => a.name.localeCompare(b.name));
}
