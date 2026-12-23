import { describe, expect, it } from 'vitest';
import { masterDataFromRow, masterDataPatch, ownerLinkDiff, ownersByIds, ownersOf } from './masterDataForm';
import type { ContactRow, HorseContactRow, HorseRow } from '@/types/db';

describe('masterDataPatch', () => {
  it('maps to columns, trims, upper-cases identifiers, blanks to null', () => {
    const patch = masterDataPatch({ registeredName: '  Demo  Star ', feiId: 'ned123', ueln: '', sire: 'Sire X' });
    expect(patch).toEqual({
      registered_name: 'Demo Star',
      fei_id: 'NED123',
      ueln: null,
      studbook: null,
      studbook_number: null,
      colour: null,
      sire: 'Sire X',
      dam: null,
      dam_sire: null,
    });
  });

  it('clips to the column limit', () => {
    expect(masterDataPatch({ feiId: 'x'.repeat(40) }).fei_id).toHaveLength(20);
  });
});

describe('masterDataFromRow', () => {
  it('reads every field, missing as null', () => {
    const row = { registered_name: 'R', dam_sire: 'DS' } as unknown as HorseRow;
    expect(masterDataFromRow(row)).toMatchObject({ registeredName: 'R', damSire: 'DS', feiId: null });
  });
});

describe('owners', () => {
  const contacts = [
    { id: 'o2', name: 'Owner B', role: 'owner' },
    { id: 'o1', name: 'Owner A', role: 'owner' },
    { id: 'v', name: 'Vet', role: 'vet' },
  ] as ContactRow[];
  const links = [
    { horse_id: 'h', contact_id: 'o2' },
    { horse_id: 'h', contact_id: 'v' },
    { horse_id: 'other', contact_id: 'o1' },
  ] as HorseContactRow[];

  it('lists only owner contacts of this horse', () => {
    expect(ownersOf('h', contacts, links).map((c) => c.id)).toEqual(['o2']);
  });

  it('diffs owner links without touching others', () => {
    expect(ownerLinkDiff(['o2'], ['o1'])).toEqual({ link: ['o1'], unlink: ['o2'] });
    expect(ownerLinkDiff(['o1'], ['o1'])).toEqual({ link: [], unlink: [] });
  });
});

describe('ownersByIds', () => {
  const c = (id: string, name: string): ContactRow => ({ id, name, role: 'owner' }) as ContactRow;
  it('keeps the picked owners, by name', () => {
    expect(ownersByIds([c('1', 'Zed'), c('2', 'Ann'), c('3', 'Bo')], ['1', '2']).map((x) => x.name)).toEqual(['Ann', 'Zed']);
  });
});
