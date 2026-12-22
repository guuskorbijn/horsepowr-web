/**
 * MIRRORED FROM THE MOBILE REPO — do not edit here.
 * Vendored from the mobile repo, commit f845dac, do not edit here.
 *
 * Source: horsepowr/src/types/document.ts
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

/** A document or media file attached to a horse (v0.3 F20). */
export interface HorseDocument {
  id: string;
  orgId: string;
  horseId: string;
  title: string;
  fileName: string;
  storagePath: string;
  mimeType: string;
  sizeBytes: number;
  createdBy: string | null;
  createdAt: string;
  source: 'app' | 'equicty';
}

/** A file the user picked on the device, before upload. */
export interface PickedFile {
  uri: string;
  name: string;
  mimeType: string | null;
  sizeBytes: number | null;
}
