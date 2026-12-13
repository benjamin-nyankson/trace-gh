import type { Theme } from '@/lib/theme';

/** [west, south, east, north] in WGS84 degrees. */
export type Bounds = [number, number, number, number];

/** Ghana's extent, from the bundled geoBoundaries region outlines. */
export const GHANA_BOUNDS: Bounds = [-3.27, 4.73, 1.21, 11.18];
/**
 * Panning is limited to West Africa so Ghana can't be lost off-screen. It must be wide enough that
 * a wide, short map can still zoom out to the whole country (MapLibre won't show outside it).
 */
export const GHANA_MAX_BOUNDS: Bounds = [-20, -2, 15, 20];
export const MAP_MIN_ZOOM = 4;
export const MAP_MAX_ZOOM = 17;

/** Served from apps/web/public. Provenance and licence: docs/data/ghana-regions.md. */
export const REGIONS_URL = '/data/ghana-regions.geojson';

/**
 * Default tile styles: OpenFreeMap public instance (free, no key, no cookies; OpenStreetMap data).
 * Terms checked 2026-12-12: https://openfreemap.org/tos/ (see PROGRESS.md, Phase 5).
 */
export const DEFAULT_STYLE_URLS: Readonly<Record<Theme, string>> = {
  dark: 'https://tiles.openfreemap.org/styles/dark',
  light: 'https://tiles.openfreemap.org/styles/positron',
};

/** Shown on every map. Required by OpenFreeMap, OpenMapTiles, OpenStreetMap and geoBoundaries. */
export const MAP_ATTRIBUTION = [
  { label: 'OpenFreeMap', href: 'https://openfreemap.org' },
  { label: '© OpenMapTiles', href: 'https://www.openmaptiles.org/' },
  { label: '© OpenStreetMap contributors', href: 'https://www.openstreetmap.org/copyright' },
  { label: 'Boundaries: geoBoundaries', href: 'https://www.geoboundaries.org/' },
] as const;

/** Accepts only absolute https URLs (http is allowed for localhost during development). */
export function isAllowedStyleUrl(value: string | undefined): value is string {
  if (!value) return false;
  try {
    const u = new URL(value);
    return (
      u.protocol === 'https:' ||
      (u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1'))
    );
  } catch {
    return false;
  }
}

export function styleUrlFor(
  theme: Theme,
  overrides: Partial<Record<Theme, string | undefined>> = {
    dark: process.env.NEXT_PUBLIC_MAP_STYLE_URL_DARK,
    light: process.env.NEXT_PUBLIC_MAP_STYLE_URL_LIGHT,
  },
): string {
  const custom = overrides[theme];
  return isAllowedStyleUrl(custom) ? custom : DEFAULT_STYLE_URLS[theme];
}
