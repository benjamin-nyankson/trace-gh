import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMapAdapter, type MapAdapterOptions, type MapStatus } from './adapter';
import { DEFAULT_STYLE_URLS, GHANA_BOUNDS, isAllowedStyleUrl, styleUrlFor } from './config';
import { buildPlaceIndex, normalise, searchPlaces, type RegionCollection } from './places';
import {
  fallbackStyle,
  firstSymbolLayerId,
  REGION_LAYER_IDS,
  REGION_SOURCE,
  regionLayers,
  roadLayerIds,
  type MapColors,
  type StyleSpecification,
} from './style';

// Tests run from apps/web (the package root).
const regions = JSON.parse(
  readFileSync(resolve(process.cwd(), 'public/data/ghana-regions.geojson'), 'utf8'),
) as RegionCollection;

const COLORS: MapColors = {
  bg: '#000',
  inset: '#111',
  surface: '#222',
  borderStrong: '#333',
  text: '#eee',
  muted: '#999',
  primaryFg: '#0f0',
  accentFg: '#00f',
};

const TILE_STYLE: StyleSpecification = {
  version: 8,
  sources: {},
  layers: [
    { id: 'background', type: 'background' },
    { id: 'water', type: 'fill', source: 'openmaptiles', 'source-layer': 'water' },
    { id: 'highway_major', type: 'line', source: 'openmaptiles', 'source-layer': 'transportation' },
    { id: 'railway', type: 'line', source: 'openmaptiles', 'source-layer': 'transportation' },
    {
      id: 'highway_name',
      type: 'symbol',
      source: 'openmaptiles',
      'source-layer': 'transportation_name',
    },
    { id: 'place_city', type: 'symbol', source: 'openmaptiles', 'source-layer': 'place' },
  ],
};

describe('bundled region data', () => {
  it('has the 16 regions of Ghana with ISO codes, inside the Ghana extent', () => {
    expect(regions.features).toHaveLength(16);
    expect(new Set(regions.features.map((f) => f.properties.iso)).size).toBe(16);
    for (const f of regions.features) expect(f.properties.iso).toMatch(/^GH-[A-Z]{2}$/);
    const idx = buildPlaceIndex(regions);
    const [w, s, e, n] = GHANA_BOUNDS;
    for (const p of idx) {
      expect(p.bounds[0]).toBeGreaterThanOrEqual(w);
      expect(p.bounds[1]).toBeGreaterThanOrEqual(s);
      expect(p.bounds[2]).toBeLessThanOrEqual(e);
      expect(p.bounds[3]).toBeLessThanOrEqual(n);
    }
  });
});

describe('style URL configuration', () => {
  it('defaults to OpenFreeMap per theme', () => {
    expect(styleUrlFor('dark', {})).toBe(DEFAULT_STYLE_URLS.dark);
    expect(styleUrlFor('light', {})).toBe(DEFAULT_STYLE_URLS.light);
  });
  it('accepts an https override and rejects unsafe values', () => {
    expect(styleUrlFor('dark', { dark: 'https://tiles.example.org/s.json' })).toBe(
      'https://tiles.example.org/s.json',
    );
    expect(styleUrlFor('dark', { dark: 'http://tiles.example.org/s.json' })).toBe(
      DEFAULT_STYLE_URLS.dark,
    );
    expect(styleUrlFor('dark', { dark: 'javascript:alert(1)' })).toBe(DEFAULT_STYLE_URLS.dark);
    expect(isAllowedStyleUrl('http://localhost:8080/style.json')).toBe(true);
    expect(isAllowedStyleUrl('not a url')).toBe(false);
  });
});

describe('public place search', () => {
  const index = buildPlaceIndex(regions);
  it('finds a region by name, prefix and "Region" suffix', () => {
    expect(searchPlaces(index, 'Ashanti')[0]?.label).toBe('Ashanti Region');
    expect(searchPlaces(index, 'ash')[0]?.label).toBe('Ashanti Region');
    expect(searchPlaces(index, 'volta region')[0]?.label).toBe('Volta Region');
  });
  it('finds a region by its capital, ignoring case and accents', () => {
    const hit = searchPlaces(index, 'KUMASI')[0];
    expect(hit?.id).toBe('GH-AH');
    expect(hit?.detail).toBe('Regional capital: Kumasi');
    expect(searchPlaces(index, 'Tamalé')[0]?.id).toBe('GH-NP');
  });
  it('ranks exact matches above partial ones', () => {
    expect(searchPlaces(index, 'western')[0]?.label).toBe('Western Region');
  });
  it('returns nothing for empty input, phone numbers or unknown places', () => {
    expect(searchPlaces(index, '   ')).toEqual([]);
    expect(searchPlaces(index, '0241234567')).toEqual([]);
    expect(searchPlaces(index, 'Paris')).toEqual([]);
  });
  it('normalises punctuation and spacing', () => {
    expect(normalise('  Sekondi–Takoradi! ')).toBe('sekondi takoradi');
  });
});

describe('style helpers', () => {
  it('finds road, rail and road-name layers', () => {
    expect(roadLayerIds(TILE_STYLE)).toEqual(['highway_major', 'railway', 'highway_name']);
  });
  it('inserts overlays below the first label layer', () => {
    expect(firstSymbolLayerId(TILE_STYLE)).toBe('highway_name');
  });
  it('builds region fill and outline layers with the requested visibility', () => {
    const layers = regionLayers(COLORS, { fallback: false, visible: false });
    expect(layers.map((l) => l.id)).toEqual([REGION_LAYER_IDS.fill, REGION_LAYER_IDS.line]);
    for (const l of layers) {
      expect(l.layout?.visibility).toBe('none');
      expect('source' in l && l.source).toBe(REGION_SOURCE);
    }
  });
  it('makes a fallback style with no remote sources', () => {
    const s = fallbackStyle(COLORS);
    expect(s.sources).toEqual({});
    expect(s.glyphs).toBeUndefined();
    expect(s.sprite).toBeUndefined();
  });
});

type Handler = (event?: unknown) => void;

/** Minimal stand-in for maplibre-gl's Map (no WebGL in unit tests). */
class FakeMap {
  static last: FakeMap | undefined;
  handlers = new Map<string, Handler[]>();
  style: StyleSpecification = { version: 8, sources: {}, layers: [] };
  styleCalls: unknown[] = [];
  layout = new Map<string, string>();
  sources = new Set<string>();
  calls: string[] = [];
  removed = false;
  constructor(public readonly options: { style: string }) {
    FakeMap.last = this;
    this.styleCalls.push(options.style);
  }
  on(type: string, fn: Handler): this {
    this.handlers.set(type, [...(this.handlers.get(type) ?? []), fn]);
    return this;
  }
  once(type: string, fn: Handler): this {
    return this.on(type, fn);
  }
  fire(type: string, event?: unknown): void {
    for (const fn of this.handlers.get(type) ?? []) fn(event);
  }
  /** Simulates a style finishing loading. */
  loadStyle(style: StyleSpecification): void {
    this.style = structuredClone(style);
    this.sources.clear();
    this.layout.clear();
    for (const l of style.layers) {
      this.layout.set(l.id, l.layout?.visibility === 'none' ? 'none' : 'visible');
    }
    this.fire('style.load');
  }
  setStyle(style: unknown): void {
    this.styleCalls.push(style);
  }
  getStyle(): StyleSpecification {
    return this.style;
  }
  getLayer(id: string): object | undefined {
    return this.layout.has(id) ? {} : undefined;
  }
  getSource(id: string): object | undefined {
    return this.sources.has(id) ? {} : undefined;
  }
  addSource(id: string): void {
    this.sources.add(id);
  }
  removeSource(id: string): void {
    this.sources.delete(id);
  }
  addLayer(layer: { id: string; layout?: { visibility?: string } }): void {
    this.layout.set(layer.id, layer.layout?.visibility ?? 'visible');
  }
  removeLayer(id: string): void {
    this.layout.delete(id);
  }
  setLayoutProperty(id: string, _name: string, value: string): void {
    this.layout.set(id, value);
  }
  getLayoutProperty(id: string): string | undefined {
    return this.layout.get(id);
  }
  getZoom(): number {
    return 6;
  }
  getBearing(): number {
    return 0;
  }
  zoomIn(): void {
    this.calls.push('zoomIn');
  }
  zoomOut(): void {
    this.calls.push('zoomOut');
  }
  resetNorth(): void {
    this.calls.push('resetNorth');
  }
  fitBounds(b: unknown): void {
    this.calls.push(`fitBounds:${JSON.stringify(b)}`);
  }
  resize(): void {
    this.calls.push('resize');
  }
  remove(): void {
    this.removed = true;
  }
}

describe('map adapter', () => {
  let statuses: MapStatus[];
  let applied: { regions: boolean; roads: boolean; roadLayerCount: number }[];

  const make = async (overrides: Partial<MapAdapterOptions> = {}) => {
    const adapter = await createMapAdapter({
      container: {} as HTMLElement,
      theme: 'dark',
      layers: { regions: true, roads: true },
      onStatus: (s) => statuses.push(s),
      onView: () => undefined,
      onLayersApplied: (a) => applied.push(a),
      styleUrl: (t) => `https://tiles.test/${t}`,
      readColors: () => COLORS,
      loadLibrary: () => Promise.resolve({ Map: FakeMap as never }),
      styleTimeoutMs: 1000,
      ...overrides,
    });
    const map = FakeMap.last;
    if (!map) throw new Error('map not created');
    return { adapter, map };
  };

  beforeEach(() => {
    statuses = [];
    applied = [];
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('starts with the themed tile style and reports ready with layers applied', async () => {
    const { adapter, map } = await make();
    expect(map.options.style).toBe('https://tiles.test/dark');
    adapter.setRegions(regions);
    map.loadStyle(TILE_STYLE);
    expect(statuses).toEqual(['loading', 'ready']);
    expect(map.sources.has(REGION_SOURCE)).toBe(true);
    expect(applied.at(-1)).toEqual({ regions: true, roads: true, roadLayerCount: 3 });
  });

  it('toggles road and region layers and reports what the map shows', async () => {
    const { adapter, map } = await make();
    adapter.setRegions(regions);
    map.loadStyle(TILE_STYLE);
    adapter.setLayers({ regions: false, roads: false });
    expect(map.layout.get('highway_major')).toBe('none');
    expect(map.layout.get('highway_name')).toBe('none');
    expect(map.layout.get('water')).toBe('visible');
    expect(map.layout.get(REGION_LAYER_IDS.line)).toBe('none');
    expect(applied.at(-1)).toEqual({ regions: false, roads: false, roadLayerCount: 3 });
  });

  it('falls back to local outlines when the style cannot be loaded', async () => {
    const { adapter, map } = await make();
    adapter.setRegions(regions);
    map.fire('error', { error: { message: 'Failed to fetch' } });
    expect(statuses).toEqual(['loading', 'fallback']);
    const fallback = map.styleCalls.at(-1) as StyleSpecification;
    expect(fallback.sources).toEqual({});
    map.loadStyle(fallback);
    expect(map.sources.has(REGION_SOURCE)).toBe(true);
    expect(applied.at(-1)).toEqual({ regions: true, roads: false, roadLayerCount: 0 });
  });

  it('falls back when the style does not arrive in time', async () => {
    await make();
    vi.advanceTimersByTime(1001);
    expect(statuses).toEqual(['loading', 'fallback']);
  });

  it('falls back after repeated tile errors, but not after one', async () => {
    const { map } = await make({ tileErrorLimit: 3 });
    map.loadStyle(TILE_STYLE);
    map.fire('error', { error: { message: '503' }, sourceId: 'openmaptiles' });
    expect(statuses.at(-1)).toBe('ready');
    map.fire('error', { error: { message: '503' }, sourceId: 'openmaptiles' });
    map.fire('error', { error: { message: '503' }, sourceId: 'openmaptiles' });
    expect(statuses.at(-1)).toBe('fallback');
  });

  it('retries the tile style after a fallback', async () => {
    const { adapter, map } = await make();
    map.fire('error', { error: { message: 'offline' } });
    adapter.retry();
    expect(map.styleCalls.at(-1)).toBe('https://tiles.test/dark');
    map.loadStyle(TILE_STYLE);
    expect(statuses).toEqual(['loading', 'fallback', 'loading', 'ready']);
  });

  it('switches to the light style when the theme changes', async () => {
    const { adapter, map } = await make();
    map.loadStyle(TILE_STYLE);
    adapter.setTheme('light');
    expect(map.styleCalls.at(-1)).toBe('https://tiles.test/light');
  });

  it('forwards camera controls and fits Ghana', async () => {
    const { adapter, map } = await make();
    adapter.zoomIn();
    adapter.zoomOut();
    adapter.resetNorth();
    adapter.fitGhana();
    expect(map.calls).toEqual([
      'zoomIn',
      'zoomOut',
      'resetNorth',
      `fitBounds:${JSON.stringify(GHANA_BOUNDS)}`,
    ]);
  });

  it('reports unsupported when WebGL is unavailable', async () => {
    // A constructor that throws, as maplibre-gl's Map does without WebGL.
    function Broken(): never {
      throw new Error('Failed to initialize WebGL');
    }
    await createMapAdapter({
      container: {} as HTMLElement,
      theme: 'dark',
      layers: { regions: true, roads: true },
      onStatus: (s) => statuses.push(s),
      onView: () => undefined,
      loadLibrary: () => Promise.resolve({ Map: Broken as never }),
    });
    expect(statuses).toEqual(['unsupported']);
  });

  it('removes the map on destroy and ignores late timers', async () => {
    const { adapter, map } = await make();
    adapter.destroy();
    vi.advanceTimersByTime(5000);
    expect(map.removed).toBe(true);
    expect(statuses).toEqual(['loading']);
  });
});
