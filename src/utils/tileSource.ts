/**
 * MIRRORED FROM THE MOBILE REPO — do not edit here.
 * Vendored from the mobile repo, commit f845dac, do not edit here.
 *
 * Source: horsepowr/src/utils/tileSource.ts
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
 * Raster map tile source — one small config so the web route map can move
 * off tile.openstreetmap.org (its usage policy forbids heavy app traffic) to
 * a keyed provider WITHOUT a code change. Pure and environment-free: the
 * caller passes what it read from its env (web: NEXT_PUBLIC_MAP_TILE_URL,
 * NEXT_PUBLIC_MAP_TILE_KEY, NEXT_PUBLIC_MAP_TILE_ATTRIBUTION). Mirrored to
 * horsepowr-web (see docs/prompts/WEB_PARITY.md). The app itself draws
 * routes on Apple/Google maps and does not use this.
 *
 * No key is ever hardcoded. With no configuration the result is exactly the
 * previous behaviour (keyless OSM tiles).
 */

export interface TileSourceConfig {
  /** e.g. "https://tiles.example.com/{z}/{x}/{y}.png?key={key}" */
  urlTemplate?: string | null;
  apiKey?: string | null;
  attribution?: string | null;
}

export interface TileSource {
  tiles: string[];
  tileSize: number;
  attribution: string;
  /** 'configured' = the provider from config; 'default' = keyless OSM fallback. */
  origin: 'configured' | 'default';
}

export const DEFAULT_TILE_SOURCE: TileSource = {
  tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
  tileSize: 256,
  attribution: '© OpenStreetMap contributors',
  origin: 'default',
};

const PLACEHOLDERS = ['{z}', '{x}', '{y}'];

/**
 * Resolves the tile source. Falls back to the default when the template is
 * missing, not https, lacks {z}/{x}/{y}, or needs a {key} that is not set —
 * a broken config must never blank the map.
 */
export function resolveTileSource(config: TileSourceConfig): TileSource {
  const template = config.urlTemplate?.trim() ?? '';
  if (template === '' || !template.startsWith('https://')) return DEFAULT_TILE_SOURCE;
  if (!PLACEHOLDERS.every((p) => template.includes(p))) return DEFAULT_TILE_SOURCE;
  const key = config.apiKey?.trim() ?? '';
  const needsKey = template.includes('{key}');
  if (needsKey && key === '') return DEFAULT_TILE_SOURCE;
  const url = needsKey ? template.split('{key}').join(encodeURIComponent(key)) : template;
  const attribution = config.attribution?.trim() ?? '';
  return {
    tiles: [url],
    tileSize: 256,
    attribution: attribution !== '' ? attribution : DEFAULT_TILE_SOURCE.attribution,
    origin: 'configured',
  };
}
