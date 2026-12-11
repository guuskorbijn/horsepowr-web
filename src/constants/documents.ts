/**
 * MIRRORED FROM THE MOBILE REPO — do not edit here.
 * Vendored from the mobile repo, commit f845dac, do not edit here.
 *
 * Source: horsepowr/src/constants/documents.ts
 *
 * CLAUDE.md forbids importing the RN repo as a build dependency, and Vercel
 * builds this repo alone, so shared domain logic is copied rather than linked.
 * The copy is deliberate and checked: `npm run check:mirror` fails when this
 * file and its source have drifted, so the duplication is visible instead of
 * silent. Fix a bug in the mobile repo and re-run the mirror; never patch here.
 *
 * These modules are PURE on purpose — that is what makes them safe to mirror.
 * Anything touching Supabase, storage or React stays on its own side.
 */

/** Private Storage bucket for horse documents (20261210000003). */
export const DOCUMENT_BUCKET = 'horse-documents';

/** Mirrors the bucket's file_size_limit and the table's size check. */
export const MAX_DOCUMENT_BYTES = 25 * 1024 * 1024;

/** Mirrors the bucket's allowed_mime_types. */
export const ALLOWED_DOCUMENT_MIME_TYPES: readonly string[] = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
];

/** A signed view link lives this long — long enough to open, short enough not to leak. */
export const DOCUMENT_LINK_SECONDS = 300;

export const MAX_DOCUMENT_TITLE = 160;
