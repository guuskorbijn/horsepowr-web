import {
  insertHorseDocument,
  uploadDocumentObject,
  type NewDocumentRow,
} from '@/data/documentRepository';
import { ALLOWED_DOCUMENT_MIME_TYPES, MAX_DOCUMENT_BYTES, MAX_DOCUMENT_TITLE } from '@/constants/documents';
import { resolveMimeType } from '@/utils/mimeType';
import { log } from '@/lib/log';
import type { Supa } from '@/lib/supabase/types';
import type { HorseDocumentRow } from '@/types/db';

/**
 * Documents per horse on the web — the same rules as the app's
 * documentService (file types and 25 MB mirror the bucket; the path shape is
 * what the storage policies key off).
 */

export type DocumentProblem = 'type' | 'size' | 'empty';

/** A file name safe for a Storage path: no folders, no odd characters, bounded. */
export function safeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? '';
  const cleaned = base
    .normalize('NFKD')
    .replace(/[^\w.-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
    .slice(-120);
  return cleaned.length > 0 ? cleaned : 'document';
}

/** `<org>/<horse>/<document>/<file>`. */
export function documentPath(orgId: string, horseId: string, documentId: string, fileName: string): string {
  return `${orgId}/${horseId}/${documentId}/${safeFileName(fileName)}`;
}

/** What the user typed, else the file name without extension. */
export function documentTitle(title: string | null | undefined, fileName: string): string {
  const typed = (title ?? '').trim();
  const fallback = fileName.replace(/\.[^.]+$/, '').trim();
  return (typed.length > 0 ? typed : fallback.length > 0 ? fallback : fileName).slice(0, MAX_DOCUMENT_TITLE);
}

export interface FileLike {
  name: string;
  type: string;
  size: number;
}

/** The MIME type to store, or null when the bucket will not take it. */
export function documentMime(file: FileLike): string | null {
  const mime = resolveMimeType({ name: file.name, mimeType: file.type === '' ? null : file.type });
  return mime !== null && ALLOWED_DOCUMENT_MIME_TYPES.includes(mime) ? mime : null;
}

export function documentProblem(file: FileLike): DocumentProblem | null {
  if (documentMime(file) === null) return 'type';
  if (file.size === 0) return 'empty';
  if (file.size > MAX_DOCUMENT_BYTES) return 'size';
  return null;
}

/** "1.2 MB", "340 KB" — a size, nothing else. */
export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/**
 * Upload first, then the row: a row never points at a missing object. A row
 * that fails after the upload leaves an orphan object (no DELETE policy, on
 * purpose) — logged so a purge job can find it.
 */
export async function addHorseDocument(
  supa: Supa,
  ctx: { orgId: string; userId: string; horseId: string },
  file: File,
  title: string | null,
  deps: { generateId?: () => string; upload?: typeof uploadDocumentObject; insert?: typeof insertHorseDocument } = {},
): Promise<HorseDocumentRow> {
  const problem = documentProblem(file);
  if (problem !== null) throw new Error(`document: ${problem}`);
  const mimeType = documentMime(file) as string;
  const id = (deps.generateId ?? (() => crypto.randomUUID()))();
  const fileName = safeFileName(file.name);
  const storagePath = documentPath(ctx.orgId, ctx.horseId, id, fileName);
  await (deps.upload ?? uploadDocumentObject)(supa, storagePath, file, mimeType);
  const row: NewDocumentRow = {
    id,
    orgId: ctx.orgId,
    horseId: ctx.horseId,
    title: documentTitle(title, file.name),
    fileName,
    storagePath,
    mimeType,
    sizeBytes: file.size,
    createdBy: ctx.userId,
  };
  try {
    return await (deps.insert ?? insertHorseDocument)(supa, row);
  } catch (err) {
    log.warn('documents: uploaded object has no row (orphan)', {
      storagePath,
      error: err instanceof Error ? err.message : String(err),
    });
    throw err;
  }
}
