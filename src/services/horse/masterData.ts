/**
 * MIRRORED FROM THE MOBILE REPO — do not edit here.
 * Vendored from the mobile repo, commit f845dac, do not edit here.
 *
 * Source: horsepowr/src/services/horse/masterData.ts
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

/**
 * PURE: horse master data (registered name, FEI, studbook, pedigree) as one
 * group — field order, length limits (matching the DB checks) and trimming.
 */

import type { HorseMasterData } from '@/types/horse';

export type MasterDataField = keyof HorseMasterData;

export interface MasterDataFieldSpec {
  field: MasterDataField;
  maxLength: number;
  /** Identifiers are typed as-is: no autocorrect, upper case. */
  identifier: boolean;
}

export const MASTER_DATA_FIELDS: readonly MasterDataFieldSpec[] = [
  { field: 'registeredName', maxLength: 160, identifier: false },
  { field: 'feiId', maxLength: 20, identifier: true },
  { field: 'ueln', maxLength: 20, identifier: true },
  { field: 'studbook', maxLength: 60, identifier: false },
  { field: 'studbookNumber', maxLength: 60, identifier: true },
  { field: 'colour', maxLength: 60, identifier: false },
  { field: 'sire', maxLength: 160, identifier: false },
  { field: 'dam', maxLength: 160, identifier: false },
  { field: 'damSire', maxLength: 160, identifier: false },
];

export type MasterDataValues = Record<MasterDataField, string | null>;

export function emptyMasterData(): MasterDataValues {
  return Object.fromEntries(MASTER_DATA_FIELDS.map((s) => [s.field, null])) as MasterDataValues;
}

/** A horse's master data with every field present (missing → null). */
export function masterDataOf(source: HorseMasterData): MasterDataValues {
  return Object.fromEntries(MASTER_DATA_FIELDS.map((s) => [s.field, source[s.field] ?? null])) as MasterDataValues;
}

/** Trimmed, blank → null, clipped to the column limit. */
export function normaliseMasterData(raw: Partial<Record<MasterDataField, string | null>>): MasterDataValues {
  return Object.fromEntries(
    MASTER_DATA_FIELDS.map(({ field, maxLength }) => {
      const value = (raw[field] ?? '').replace(/\s+/g, ' ').trim();
      return [field, value === '' ? null : value.slice(0, maxLength)];
    }),
  ) as MasterDataValues;
}

/** The filled fields, in display order (for the detail card). */
export function filledMasterData(values: HorseMasterData): Array<{ field: MasterDataField; value: string }> {
  return MASTER_DATA_FIELDS.flatMap(({ field }) => {
    const value = values[field];
    return value ? [{ field, value }] : [];
  });
}
