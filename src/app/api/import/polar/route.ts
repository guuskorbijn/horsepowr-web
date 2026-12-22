import { NextResponse, type NextRequest } from 'next/server';
import { getServerSupabase } from '@/lib/supabase/server';
import { sha256Hex } from '@/lib/deterministicId';
import { downloadArchiveRaw, getInboxRecord, setInboxStatus, type PolarInboxRecord } from '@/data/polarRepository';
import type { Supa } from '@/lib/supabase/types';
import { archiveFileInput, archiveRegistry, isArchiveRide } from '@/services/import/polarInboxRide';
import { ImportError, type ActivityFileInput, type ParsedActivity } from '@/services/import/types';
import { commitImport, parseAnnotations } from '@/services/import/importCommit';
import { defaultParserRegistry } from '@/services/import/parserRegistry';
import { normaliseActivity } from '@/services/import/importService';
import { handleImportFailure, importErrorResponse, requireImporter } from '@/services/import/importHttp.server';

export const runtime = 'nodejs';

/**
 * POST /api/import/polar — file a ride that arrived through Polar AccessLink.
 *
 * Body: { inboxId, horseId } to import, or { inboxId, dismiss: true }.
 *
 * The ride's TCX goes through EXACTLY the file-import pipeline (same parser,
 * same normalisation, same idempotent commit), so an API ride and an uploaded
 * file of the same ride cannot disagree about what was measured. RLS on
 * `polar_inbox` and `sessions` is the real gate.
 *
 * Archive rides (`source` polar_coach / polar_export) carry no TCX: the raw
 * gzipped TCX/JSON is read from storage (`raw_path`). The session gets the
 * row's own source and the SAME deterministic ids the archive importer would
 * have used, so a later importer run cannot file the ride twice.
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  const gate = await requireImporter();
  if (!gate.ok) return gate.response;
  // Filing or dismissing updates polar_inbox, which RLS allows trainers only.
  if (!gate.ctx.capabilities.canManage) return importErrorResponse('not-allowed');
  try {
    const body = (await request.json()) as { inboxId?: unknown; horseId?: unknown; dismiss?: unknown };
    if (typeof body.inboxId !== 'string') return importErrorResponse('empty');
    const supa = await getServerSupabase();
    const record = await getInboxRecord(supa, body.inboxId);
    if (record === null || record.status !== 'pending') return importErrorResponse('empty');

    if (body.dismiss === true) {
      await setInboxStatus(supa, record.id, 'dismissed', null);
      return NextResponse.json({ outcome: 'dismissed' });
    }
    if (typeof body.horseId !== 'string' || body.horseId === '') {
      return importErrorResponse('horse-not-found');
    }

    const ride = await readRide(supa, record);
    const result = await commitImport(supa, {
      orgId: gate.ctx.org.id,
      horseId: body.horseId,
      activity: normaliseActivity(ride.parsed),
      fileSha256: sha256Hex(ride.file.bytes),
      annotations: parseAnnotations({ trainingType: null, environment: null, locationName: null }),
      polarExerciseId: record.polar_exercise_id,
      archive: isArchiveRide(record)
        ? { source: record.source, externalId: record.polar_exercise_id }
        : undefined,
    });
    await setInboxStatus(supa, record.id, 'imported', result.sessionId);
    return NextResponse.json(result);
  } catch (err: unknown) {
    return handleImportFailure(err, 'import/polar');
  }
}

async function readRide(
  supa: Supa,
  record: PolarInboxRecord,
): Promise<{ file: ActivityFileInput; parsed: ParsedActivity }> {
  if (isArchiveRide(record)) {
    if (record.raw_path === null) throw new ImportError('empty');
    const file = archiveFileInput(record.raw_path, await downloadArchiveRaw(supa, record.raw_path));
    return { file, parsed: archiveRegistry.parse(file) };
  }
  if (record.tcx === null) throw new ImportError('empty');
  const file = { fileName: `polar-${record.polar_exercise_id}.tcx`, bytes: new TextEncoder().encode(record.tcx) };
  return { file, parsed: defaultParserRegistry.parse(file) };
}
