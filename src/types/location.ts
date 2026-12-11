/**
 * MIRRORED FROM THE MOBILE REPO — do not edit here.
 * Vendored from the mobile repo, commit f845dac, do not edit here.
 *
 * Source: horsepowr/src/types/location.ts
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

export interface Location {
  id: string;
  org_id: string;
  name: string;
  /** ISO 3166-1 alpha-2, e.g. 'NL'. */
  country: string | null;
  /**
   * IANA zone of the yard (20261211000000). Null only when the server predates
   * that migration — callers then fall back to the device zone.
   */
  timezone: string | null;
  created_at: string;
}

/** What the trainer-only location admin writes. Already validated. */
export interface LocationInput {
  name: string;
  country: string | null;
  timeZone: string;
}
