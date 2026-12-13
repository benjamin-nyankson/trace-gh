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
