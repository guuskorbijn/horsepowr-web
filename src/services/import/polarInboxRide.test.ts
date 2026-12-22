import { gzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { archiveFileInput, archiveFileName, archiveRegistry, isArchiveRide } from '@/services/import/polarInboxRide';

const fixture = (name: string): Uint8Array =>
  new Uint8Array(readFileSync(join(__dirname, '__fixtures__', name)));

describe('polar inbox archive rides', () => {
  it('tells archive rides from AccessLink rides by their own source', () => {
    expect(isArchiveRide({ source: 'polar_coach' })).toBe(true);
    expect(isArchiveRide({ source: 'polar_export' })).toBe(true);
    expect(isArchiveRide({ source: 'polar_accesslink' })).toBe(false);
  });

  it('derives the parser file name from raw_path, refusing anything but .tcx.gz/.json.gz', () => {
    expect(archiveFileName('org/polar_coach/123.tcx.gz')).toBe('123.tcx');
    expect(archiveFileName('org/polar_export/abc.json.gz')).toBe('abc.json');
    expect(() => archiveFileName('org/polar_coach/123.fit.gz')).toThrow();
    expect(() => archiveFileName('org/polar_coach/123.tcx')).toThrow();
  });

  it('unzips a gzipped TCX and parses it with the shared TCX parser', () => {
    const raw = fixture('ride.tcx');
    const file = archiveFileInput('org/polar_coach/1.tcx.gz', new Uint8Array(gzipSync(raw)));
    expect(file.bytes).toEqual(raw);
    const parsed = archiveRegistry.parse(file);
    expect(parsed.format).toBe('tcx');
    expect(parsed.hr.length).toBeGreaterThan(0);
  });

  it('rejects bytes that are not gzip', () => {
    expect(() => archiveFileInput('org/polar_coach/1.tcx.gz', new TextEncoder().encode('<xml/>'))).toThrow();
  });
});
