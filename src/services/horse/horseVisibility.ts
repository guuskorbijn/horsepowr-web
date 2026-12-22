/**
 * MIRRORED FROM THE MOBILE REPO — do not edit here.
 * Vendored from the mobile repo, commit 2b54c69, do not edit here.
 *
 * Source: horsepowr/src/services/horse/horseVisibility.ts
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
 * PURE: which horses a list or a picker shows (v0.5).
 *
 * Two independent states, decided with Lips:
 *  - INACTIVE (`active = false`, no `archived_at`): temporarily out of work,
 *    e.g. rehab. Still in the stable list (with a badge); left out of NEW
 *    planning by default.
 *  - ARCHIVED (`archived_at` set, always inactive): stopped training for good.
 *    Hidden everywhere unless the user asks for "Show archived". History and
 *    sessions stay reachable from the horse itself.
 */

export interface HorseStateLike {
  id: string;
  active: boolean;
  archivedAt?: string | null;
}

export type HorseStatus = 'active' | 'inactive' | 'archived';

export function horseStatus(horse: HorseStateLike): HorseStatus {
  if (horse.archivedAt) return 'archived';
  return horse.active ? 'active' : 'inactive';
}

export function isArchived(horse: HorseStateLike): boolean {
  return Boolean(horse.archivedAt);
}

/** Lists: everything but archived, unless `showArchived`. */
export function listedHorses<T extends HorseStateLike>(horses: readonly T[], showArchived: boolean): T[] {
  return showArchived ? [...horses] : horses.filter((h) => !isArchived(h));
}

/**
 * Pickers for NEW planning / a new session: active horses only, plus the
 * horse(s) already chosen (editing an item for a horse now in rehab must not
 * silently drop it). `includeInactive` widens to inactive, never to archived.
 */
export function plannableHorses<T extends HorseStateLike>(
  horses: readonly T[],
  options: { keepIds?: ReadonlyArray<string | null | undefined>; includeInactive?: boolean } = {},
): T[] {
  const keep = new Set((options.keepIds ?? []).filter((id): id is string => typeof id === 'string'));
  return horses.filter((h) => {
    if (keep.has(h.id)) return true;
    if (isArchived(h)) return false;
    return h.active || options.includeInactive === true;
  });
}

/** i18n key of the badge a list shows for this horse. */
export function horseStatusLabelKey(horse: HorseStateLike): string {
  const status = horseStatus(horse);
  return status === 'active' ? 'horses.statusActive' : status === 'archived' ? 'horses.statusArchived' : 'horses.statusInactive';
}
