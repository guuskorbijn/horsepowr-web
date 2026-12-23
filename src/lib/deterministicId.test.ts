import { describe, expect, it } from 'vitest';
import { importSessionId, sha256Hex, uuidV5 } from '@/lib/deterministicId';

describe('deterministic ids', () => {
  it('matches the RFC 4122 v5 reference vector', () => {
    // DNS namespace, "www.example.com" -> the widely published v5 result.
    expect(uuidV5('www.example.com', '6ba7b810-9dad-11d1-80b4-00c04fd430c8')).toBe(
      '2ed6657d-e927-568b-95e1-2665a8aea6a2',
    );
  });

  it('hashes bytes with SHA-256', () => {
    expect(sha256Hex(new TextEncoder().encode('abc'))).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('gives the same file the same session id per horse, and a different one per horse or org', () => {
    const a = importSessionId('org-a', 'horse-1', 'f00d');
    expect(importSessionId('org-a', 'horse-1', 'f00d')).toBe(a);
    expect(importSessionId('org-a', 'horse-2', 'f00d')).not.toBe(a);
    expect(importSessionId('org-b', 'horse-1', 'f00d')).not.toBe(a);
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});

describe('Polar archive ids match the app importer', () => {
  // Expected values computed with horsepowr scripts/import/polar-archive/ids.ts
  // (sessionIdFor / measurementIdFor) at app main 006d8a1.
  it('session and measurement ids', async () => {
    const { archiveSessionId, archiveMeasurementId } = await import('@/lib/deterministicId');
    const s = archiveSessionId('0a11ce00-0000-4000-8000-000000000001', 'polar_coach', 'e2e-coach-0001');
    expect(s).toBe('3629afcf-bf19-5b41-a1f3-25427821f79c');
    expect(archiveMeasurementId(s, 'hr', 0)).toBe('d72fdffc-86e5-521f-8734-86a403f05ccc');
    expect(archiveMeasurementId(s, 'gps', 7)).toBe('c5b0f1dc-2628-5c32-aeae-724b7a1dd92c');
  });
});
