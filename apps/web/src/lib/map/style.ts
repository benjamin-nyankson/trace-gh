import type { Map as MapLibreMap } from 'maplibre-gl';

export type StyleSpecification = Exclude<Parameters<MapLibreMap['setStyle']>[0], string | null>;
export type LayerSpecification = StyleSpecification['layers'][number];

export const REGION_SOURCE = 'tgh-regions';
export const REGION_LAYER_IDS = {
  fill: 'tgh-regions-fill',
  line: 'tgh-regions-line',
} as const;

/** OpenMapTiles schema layers that hold roads, rail and their names. */
const ROAD_SOURCE_LAYERS = new Set(['transportation', 'transportation_name']);

/** Colours come from the design tokens, so the map follows the active theme. */
export interface MapColors {
  bg: string;
  inset: string;
  surface: string;
  borderStrong: string;
  text: string;
  muted: string;
  primaryFg: string;
  accentFg: string;
}

export function readMapColors(root: HTMLElement = document.documentElement): MapColors {
  const css = getComputedStyle(root);
  const v = (name: string, fallback: string): string =>
    css.getPropertyValue(name).trim() || fallback;
  return {
    bg: v('--bg', '#061923'),
    inset: v('--inset', '#0b2130'),
    surface: v('--surface', '#102936'),
    borderStrong: v('--border-strong', '#3b5866'),
    text: v('--text', '#e2e8f0'),
    muted: v('--muted', '#94a3b8'),
    primaryFg: v('--primary-fg', '#3ccb7f'),
    accentFg: v('--accent-fg', '#5aa5ec'),
  };
}

function sourceLayerOf(layer: LayerSpecification): string | undefined {
  return 'source-layer' in layer ? layer['source-layer'] : undefined;
}

/** Road, rail and road-name layers of an OpenMapTiles-schema style (toggled by the Roads layer). */
export function roadLayerIds(style: Pick<StyleSpecification, 'layers'>): string[] {
  return style.layers
    .filter((l) => {
      const sl = sourceLayerOf(l);
      return sl !== undefined && ROAD_SOURCE_LAYERS.has(sl);
    })
    .map((l) => l.id);
}

/** First symbol layer: overlays are inserted below it so place names stay readable. */
export function firstSymbolLayerId(style: Pick<StyleSpecification, 'layers'>): string | undefined {
  return style.layers.find((l) => l.type === 'symbol')?.id;
}

export function regionLayers(
  colors: MapColors,
  options: { fallback: boolean; visible: boolean },
): LayerSpecification[] {
  const visibility = options.visible ? 'visible' : 'none';
  // Region names come from the base map's own labels; the offline fallback shows outlines only.
  return [
    {
      id: REGION_LAYER_IDS.fill,
      type: 'fill',
      source: REGION_SOURCE,
      layout: { visibility },
      paint: options.fallback
        ? { 'fill-color': colors.surface, 'fill-opacity': 1 }
        : { 'fill-color': colors.primaryFg, 'fill-opacity': 0.05 },
    },
    {
      id: REGION_LAYER_IDS.line,
      type: 'line',
      source: REGION_SOURCE,
      layout: { visibility, 'line-join': 'round' },
      paint: {
        'line-color': options.fallback ? colors.borderStrong : colors.muted,
        'line-opacity': 0.85,
        'line-width': ['interpolate', ['linear'], ['zoom'], 5, 0.8, 9, 1.6],
      },
    },
  ];
}

/** Used when the tile service cannot be reached: a plain background plus the local outlines. */
export function fallbackStyle(colors: MapColors): StyleSpecification {
  return {
    version: 8,
    sources: {},
    layers: [
      { id: 'tgh-background', type: 'background', paint: { 'background-color': colors.inset } },
    ],
  };
}

// ---------------------------------------------------------------- authorised points overlay

export const POINT_SOURCE = 'tgh-points';
export const ACCURACY_SOURCE = 'tgh-accuracy';
export const TRAIL_SOURCE = 'tgh-trail';
export const OVERLAY_LAYER_IDS = {
  accuracy: 'tgh-accuracy-fill',
  accuracyLine: 'tgh-accuracy-line',
  trail: 'tgh-trail-line',
  point: 'tgh-point',
} as const;

/** A location the viewer is authorised to see. Never derived from a phone number. */
export interface MapPoint {
  id: string;
  longitude: number;
  latitude: number;
  accuracyM: number;
  /** Older than the stale threshold: drawn muted, never as live. */
  stale: boolean;
  /** "mine": this account's own device. "shared": shared with this account. */
  kind: 'mine' | 'shared';
}

const EARTH_RADIUS_M = 6_371_008.8;

/** Accuracy circle as a polygon (no extra dependency). */
export function circlePolygon(
  longitude: number,
  latitude: number,
  radiusM: number,
  steps = 48,
): [number, number][] {
  const ring: [number, number][] = [];
  const latRad = (latitude * Math.PI) / 180;
  const dLat = (radiusM / EARTH_RADIUS_M) * (180 / Math.PI);
  const dLng = dLat / Math.max(Math.cos(latRad), 1e-6);
  for (let i = 0; i <= steps; i += 1) {
    const a = (i / steps) * 2 * Math.PI;
    ring.push([longitude + dLng * Math.cos(a), latitude + dLat * Math.sin(a)]);
  }
  return ring;
}

export function pointFeatures(points: readonly MapPoint[]): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: points.map((p) => ({
      type: 'Feature',
      properties: { id: p.id, stale: p.stale, kind: p.kind },
      geometry: { type: 'Point', coordinates: [p.longitude, p.latitude] },
    })),
  };
}

export function accuracyFeatures(points: readonly MapPoint[]): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: points.map((p) => ({
      type: 'Feature',
      properties: { id: p.id, stale: p.stale, kind: p.kind },
      geometry: {
        type: 'Polygon',
        coordinates: [circlePolygon(p.longitude, p.latitude, Math.max(p.accuracyM, 5))],
      },
    })),
  };
}

export function trailFeature(coords: readonly [number, number][]): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features:
      coords.length >= 2
        ? [
            {
              type: 'Feature',
              properties: {},
              geometry: { type: 'LineString', coordinates: coords.map((c) => [c[0], c[1]]) },
            },
          ]
        : [],
  };
}

export function overlayLayers(colors: MapColors): LayerSpecification[] {
  const color = [
    'case',
    ['get', 'stale'],
    colors.muted,
    ['==', ['get', 'kind'], 'mine'],
    colors.primaryFg,
    colors.accentFg,
  ] as unknown as string;
  return [
    {
      id: OVERLAY_LAYER_IDS.accuracy,
      type: 'fill',
      source: ACCURACY_SOURCE,
      paint: { 'fill-color': color, 'fill-opacity': 0.14 },
    },
    {
      id: OVERLAY_LAYER_IDS.accuracyLine,
      type: 'line',
      source: ACCURACY_SOURCE,
      paint: {
        'line-color': color,
        'line-opacity': 0.6,
        'line-width': 1,
        'line-dasharray': [2, 2],
      },
    },
    {
      id: OVERLAY_LAYER_IDS.trail,
      type: 'line',
      source: TRAIL_SOURCE,
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': colors.primaryFg, 'line-width': 3, 'line-opacity': 0.85 },
    },
    {
      id: OVERLAY_LAYER_IDS.point,
      type: 'circle',
      source: POINT_SOURCE,
      paint: {
        'circle-radius': 7,
        'circle-color': color,
        'circle-stroke-color': colors.surface,
        'circle-stroke-width': 2,
        'circle-opacity': ['case', ['get', 'stale'], 0.7, 1] as unknown as number,
      },
    },
  ];
}
