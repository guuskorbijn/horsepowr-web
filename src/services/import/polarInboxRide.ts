import { gunzipSync } from 'node:zlib';
import { createParserRegistry, type ParserRegistry } from '@/services/import/parserRegistry';
import { tcxParser } from '@/services/import/tcxParser';
import { polarJsonParser } from '@/services/import/polarJsonParser';
import { MAX_FILE_BYTES } from '@/services/import/importLimits';
import { ImportError, type ActivityFileInput } from '@/services/import/types';
import type { PolarInboxRecord } from '@/data/polarRepository';

/**
 * Turning an inbox row into the bytes the ONE import pipeline reads
 * (server-only: node:zlib).
 *
 *  - AccessLink ride: the TCX is in the row.
 *  - Archive ride (`polar_coach` / `polar_export`): the row only REFERENCES
 *    the raw file (`raw_path`, gzip TCX or Polar JSON) in the private bucket;
 *    the caller downloads it and this module unzips it.
 *
 * Parsing goes through the same TCX parser as a file import; Polar JSON has
 * its own parser (same rules as the app's archive importer).
 */

/** Only these two formats ever reach the archive inbox. */
export const archiveRegistry: ParserRegistry = createParserRegistry([tcxParser, polarJsonParser]);

export function isArchiveRide(record: Pick<PolarInboxRecord, 'source'>): record is Pick<PolarInboxRecord, 'source'> & {
  source: 'polar_coach' | 'polar_export';
} {
  return record.source === 'polar_coach' || record.source === 'polar_export';
}

/** "<org>/polar_coach/123.tcx.gz" → "123.tcx" (the extension picks the parser). */
export function archiveFileName(rawPath: string): string {
  const base = rawPath.split('/').pop() ?? '';
  if (!/\.(tcx|json)\.gz$/i.test(base)) throw new ImportError('unsupported-extension', base);
  return base.replace(/\.gz$/i, '');
}

export function gunzipBounded(gz: Uint8Array): Uint8Array {
  try {
    return new Uint8Array(gunzipSync(gz, { maxOutputLength: MAX_FILE_BYTES }));
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    if (/maxOutputLength|buffer|too large/i.test(message)) throw new ImportError('too-large');
    throw new ImportError('unreadable', message);
  }
}

/** The file input for an archive ride from its downloaded gzip bytes. */
export function archiveFileInput(rawPath: string, gz: Uint8Array): ActivityFileInput {
  return { fileName: archiveFileName(rawPath), bytes: gunzipBounded(gz) };
}
