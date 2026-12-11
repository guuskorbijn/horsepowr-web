import type { Supa } from '@/lib/supabase/types';
import { RepositoryError, unwrap } from '@/data/errors';
import { DOCUMENT_BUCKET, DOCUMENT_LINK_SECONDS } from '@/constants/documents';
import type { HorseDocumentRow } from '@/types/db';

/**
 * Documents per horse (v0.3 F20): rows in `horse_documents`, files in the
 * PRIVATE bucket `horse-documents` at `<org>/<horse>/<doc id>/<file>`.
 * Removal is a `deleted_at` tombstone (no DELETE policy); reading a file is a
 * short-lived signed link, refused by RLS for a horse the user cannot see.
 */

export async function listHorseDocuments(supa: Supa, horseId: string): Promise<HorseDocumentRow[]> {
  return unwrap<HorseDocumentRow[]>(
    await supa
      .from('horse_documents')
      .select('*')
      .eq('horse_id', horseId)
      .is('deleted_at', null)
      .order('created_at', { ascending: false }),
    'listHorseDocuments',
  );
}

export async function uploadDocumentObject(supa: Supa, path: string, file: Blob, mimeType: string): Promise<void> {
  const { error } = await supa.storage.from(DOCUMENT_BUCKET).upload(path, file, { contentType: mimeType, upsert: false });
  if (error) throw new RepositoryError(`uploadDocumentObject: ${error.message}`);
}

export interface NewDocumentRow {
  id: string;
  orgId: string;
  horseId: string;
  title: string;
  fileName: string;
  storagePath: string;
  mimeType: string;
  sizeBytes: number;
  createdBy: string;
}

export async function insertHorseDocument(supa: Supa, row: NewDocumentRow): Promise<HorseDocumentRow> {
  return unwrap<HorseDocumentRow>(
    await supa
      .from('horse_documents')
      .insert({
        id: row.id,
        org_id: row.orgId,
        horse_id: row.horseId,
        title: row.title,
        file_name: row.fileName,
        storage_path: row.storagePath,
        mime_type: row.mimeType,
        size_bytes: row.sizeBytes,
        created_by: row.createdBy,
      })
      .select('*')
      .single(),
    'insertHorseDocument',
  );
}

export async function tombstoneHorseDocument(supa: Supa, id: string, deletedAt: string): Promise<void> {
  unwrap(
    await supa.from('horse_documents').update({ deleted_at: deletedAt }).eq('id', id).select('id'),
    'tombstoneHorseDocument',
  );
}

export async function createDocumentLink(supa: Supa, path: string, seconds: number = DOCUMENT_LINK_SECONDS): Promise<string> {
  const { data, error } = await supa.storage.from(DOCUMENT_BUCKET).createSignedUrl(path, seconds);
  if (error || !data) throw new RepositoryError(`createDocumentLink: ${error?.message ?? 'no link'}`);
  return data.signedUrl;
}
