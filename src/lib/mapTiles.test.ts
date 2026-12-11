import { afterEach, describe, expect, it, vi } from 'vitest';
import { mapStyleFromEnv } from './mapTiles';

const sourceOf = (style: ReturnType<typeof mapStyleFromEnv>) => style.sources.base as { tiles: string[]; attribution: string };

describe('mapStyleFromEnv', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('uses the keyless OSM tiles when nothing is configured', () => {
    vi.stubEnv('NEXT_PUBLIC_MAP_TILE_URL', '');
    const src = sourceOf(mapStyleFromEnv());
    expect(src.tiles).toEqual(['https://tile.openstreetmap.org/{z}/{x}/{y}.png']);
    expect(src.attribution).toContain('OpenStreetMap');
  });

  it('uses the configured provider with its key and attribution', () => {
    vi.stubEnv('NEXT_PUBLIC_MAP_TILE_URL', 'https://tiles.example.test/{z}/{x}/{y}.png?key={key}');
    vi.stubEnv('NEXT_PUBLIC_MAP_TILE_KEY', 'k 1');
    vi.stubEnv('NEXT_PUBLIC_MAP_TILE_ATTRIBUTION', '© Example');
    const src = sourceOf(mapStyleFromEnv());
    expect(src.tiles).toEqual(['https://tiles.example.test/{z}/{x}/{y}.png?key=k%201']);
    expect(src.attribution).toBe('© Example');
  });

  it('falls back when the template needs a key that is missing', () => {
    vi.stubEnv('NEXT_PUBLIC_MAP_TILE_URL', 'https://tiles.example.test/{z}/{x}/{y}.png?key={key}');
    vi.stubEnv('NEXT_PUBLIC_MAP_TILE_KEY', '');
    expect(sourceOf(mapStyleFromEnv()).tiles[0]).toContain('openstreetmap');
  });
});
