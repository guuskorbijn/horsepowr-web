import { describe, expect, it } from 'vitest';
import { capabilitiesFor } from './roles';

describe('capabilitiesFor (mirrored app permissions)', () => {
  it('trainer does everything', () => {
    expect(capabilitiesFor('trainer')).toEqual({
      canEdit: true, canManage: true, perHorseScoped: false, canImport: true, isOwner: false,
    });
  });

  it('staff does daily work but no stable admin', () => {
    expect(capabilitiesFor('staff')).toEqual({
      canEdit: true, canManage: false, perHorseScoped: false, canImport: true, isOwner: false,
    });
  });

  it('owner is read-only and scoped to its own horses', () => {
    expect(capabilitiesFor('owner')).toEqual({
      canEdit: false, canManage: false, perHorseScoped: true, canImport: false, isOwner: true,
    });
  });

  it('vet is read-only across the stable; an unknown role gets nothing', () => {
    expect(capabilitiesFor('vet')).toEqual({
      canEdit: false, canManage: false, perHorseScoped: false, canImport: false, isOwner: false,
    });
    expect(capabilitiesFor(null).canEdit).toBe(false);
  });
});
