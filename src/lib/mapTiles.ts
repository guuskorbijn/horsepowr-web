import type { StyleSpecification } from 'maplibre-gl';
import { resolveTileSource, type TileSource, type TileSourceConfig } from '@/utils/tileSource';

/**
 * Map tiles from NEXT_PUBLIC_MAP_TILE_URL / _KEY / _ATTRIBUTION (Vercel env;
 * no key in the repo). Unset or invalid → the current keyless OSM tiles, via
 * the mirrored resolveTileSource (same rules as the app).
 *
 * The env reads are literal so Next inlines them into the client bundle. The
 * key is a PUBLIC tile key by nature (it ends up in tile URLs in the browser);
 * restrict it by referrer at the provider.
 */
export function envTileConfig(): TileSourceConfig {
  return {
    urlTemplate: process.env.NEXT_PUBLIC_MAP_TILE_URL ?? null,
    apiKey: process.env.NEXT_PUBLIC_MAP_TILE_KEY ?? null,
    attribution: process.env.NEXT_PUBLIC_MAP_TILE_ATTRIBUTION ?? null,
  };
}

export function tileStyle(source: TileSource): StyleSpecification {
  return {
    version: 8,
    sources: {
      base: {
        type: 'raster',
        tiles: source.tiles,
        tileSize: source.tileSize,
        attribution: source.attribution,
      },
    },
    layers: [{ id: 'base', type: 'raster', source: 'base' }],
  };
}

export function mapStyleFromEnv(): StyleSpecification {
  return tileStyle(resolveTileSource(envTileConfig()));
}
