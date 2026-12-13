import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import type { Theme } from '@/lib/theme';
import {
  GHANA_BOUNDS,
  GHANA_MAX_BOUNDS,
  MAP_MAX_ZOOM,
  MAP_MIN_ZOOM,
  styleUrlFor,
  type Bounds,
} from './config';
import { loadMapLibre, type MapLibreModule } from './maplibre-loader';
import type { RegionCollection } from './places';
import {
  ACCURACY_SOURCE,
  accuracyFeatures,
  fallbackStyle,
  firstSymbolLayerId,
  overlayLayers,
  POINT_SOURCE,
  pointFeatures,
  readMapColors,
  REGION_LAYER_IDS,
  REGION_SOURCE,
  regionLayers,
  roadLayerIds,
  TRAIL_SOURCE,
  trailFeature,
  type MapColors,
  type MapPoint,
} from './style';

/** loading: style requested. ready: tile style shown. fallback: tiles unreachable, outlines only. */
export type MapStatus = 'loading' | 'ready' | 'fallback' | 'unsupported';

export interface MapLayerState {
  regions: boolean;
  roads: boolean;
}

/** What the map actually shows after a layer change (read back from the map, not assumed). */
export interface AppliedLayers {
  regions: boolean;
  roads: boolean;
  /** Road layers found in the current style (0 when the fallback is shown). */
  roadLayerCount: number;
}

export interface MapViewState {
  zoom: number;
  bearing: number;
}

/**
 * The only surface the app uses to talk to the map library. Screens never import MapLibre
 * directly, so the provider can change without touching them.
 */
export interface MapAdapter {
  zoomIn: () => void;
  zoomOut: () => void;
  resetNorth: () => void;
  fitGhana: () => void;
  fitBounds: (bounds: Bounds) => void;
  setLayers: (layers: MapLayerState) => void;
  setRegions: (regions: RegionCollection) => void;
  setTheme: (theme: Theme) => void;
  /** Authorised points (with accuracy circles) and an optional own trail. */
  setOverlay: (overlay: MapOverlay) => void;
  /** Tries the tile style again after a fallback. */
  retry: () => void;
  resize: () => void;
  destroy: () => void;
}

export interface MapOverlay {
  points: readonly MapPoint[];
  trail: readonly [number, number][];
}

export interface MapAdapterOptions {
  container: HTMLElement;
  theme: Theme;
  layers: MapLayerState;
  onStatus: (status: MapStatus) => void;
  onView: (view: MapViewState) => void;
  onLayersApplied?: (applied: AppliedLayers) => void;
  styleUrl?: (theme: Theme) => string;
  readColors?: () => MapColors;
  loadLibrary?: () => Promise<Pick<MapLibreModule, 'Map'>>;
  /** Fall back if the style has not loaded by then. */
  styleTimeoutMs?: number;
  /** Fall back after this many tile errors within tileErrorWindowMs. */
  tileErrorLimit?: number;
  tileErrorWindowMs?: number;
}

const FIT_PADDING = 16;

const NOOP_ADAPTER: MapAdapter = {
  zoomIn: () => undefined,
  zoomOut: () => undefined,
  resetNorth: () => undefined,
  fitGhana: () => undefined,
  fitBounds: () => undefined,
  setLayers: () => undefined,
  setRegions: () => undefined,
  setTheme: () => undefined,
  setOverlay: () => undefined,
  retry: () => undefined,
  resize: () => undefined,
  destroy: () => undefined,
};

export async function createMapAdapter(options: MapAdapterOptions): Promise<MapAdapter> {
  const lib = await (options.loadLibrary ?? loadMapLibre)();
  let map: MapLibreMap;
  try {
    map = new lib.Map({
      container: options.container,
      style: (options.styleUrl ?? styleUrlFor)(options.theme),
      bounds: GHANA_BOUNDS,
      fitBoundsOptions: { padding: FIT_PADDING },
      maxBounds: GHANA_MAX_BOUNDS,
      minZoom: MAP_MIN_ZOOM,
      maxZoom: MAP_MAX_ZOOM,
      // 2D only: no tilt, so rotation is the only extra gesture.
      maxPitch: 0,
      pitchWithRotate: false,
      touchPitch: false,
      renderWorldCopies: false,
      // Attribution is rendered by the app (MapAttribution) so it matches the design.
      attributionControl: false,
    });
  } catch {
    // No WebGL (or it is disabled): the screen shows an explanation instead of a map.
    options.onStatus('unsupported');
    return NOOP_ADAPTER;
  }
  return new MapLibreAdapter(map, options);
}

class MapLibreAdapter implements MapAdapter {
  private mode: 'tiles' | 'fallback' = 'tiles';
  private styleReady = false;
  private styleTimer: ReturnType<typeof setTimeout> | undefined;
  private tileErrors: number[] = [];
  private regions: RegionCollection | undefined;
  private overlay: MapOverlay = { points: [], trail: [] };
  private theme: Theme;
  private layers: MapLayerState;
  private destroyed = false;
  private readonly styleUrl: (theme: Theme) => string;
  private readonly readColors: () => MapColors;

  constructor(
    private readonly map: MapLibreMap,
    private readonly options: MapAdapterOptions,
  ) {
    this.theme = options.theme;
    this.layers = options.layers;
    this.styleUrl = options.styleUrl ?? styleUrlFor;
    this.readColors = options.readColors ?? (() => readMapColors());
    options.onStatus('loading');
    this.armStyleTimer();
    map.on('style.load', this.onStyleLoad);
    map.on('error', this.onError);
    map.on('moveend', this.emitView);
    map.once('load', this.emitView);
  }

  zoomIn = (): void => {
    this.map.zoomIn();
  };

  zoomOut = (): void => {
    this.map.zoomOut();
  };

  resetNorth = (): void => {
    this.map.resetNorth();
  };

  fitGhana = (): void => {
    this.map.fitBounds(GHANA_BOUNDS, { padding: FIT_PADDING, bearing: this.map.getBearing() });
  };

  fitBounds = (bounds: Bounds): void => {
    this.map.fitBounds(bounds, { padding: 32, maxZoom: 10, bearing: this.map.getBearing() });
  };

  setLayers = (layers: MapLayerState): void => {
    this.layers = layers;
    if (this.styleReady) this.applyLayerVisibility();
  };

  setRegions = (regions: RegionCollection): void => {
    this.regions = regions;
    if (this.styleReady) {
      this.addOverlays();
      this.applyLayerVisibility();
    }
  };

  setOverlay = (overlay: MapOverlay): void => {
    this.overlay = overlay;
    if (this.styleReady) this.addPointOverlay();
  };

  setTheme = (theme: Theme): void => {
    if (theme === this.theme) return;
    this.theme = theme;
    if (this.mode === 'tiles') this.loadTileStyle();
    else this.loadFallbackStyle();
  };

  retry = (): void => {
    this.mode = 'tiles';
    this.tileErrors = [];
    this.loadTileStyle();
  };

  resize = (): void => {
    this.map.resize();
  };

  destroy = (): void => {
    this.destroyed = true;
    clearTimeout(this.styleTimer);
    this.map.remove();
  };

  private loadTileStyle(): void {
    this.styleReady = false;
    this.options.onStatus('loading');
    this.armStyleTimer();
    this.map.setStyle(this.styleUrl(this.theme), { diff: false });
  }

  private loadFallbackStyle(): void {
    this.styleReady = false;
    clearTimeout(this.styleTimer);
    this.map.setStyle(fallbackStyle(this.readColors()), { diff: false });
  }

  private armStyleTimer(): void {
    clearTimeout(this.styleTimer);
    this.styleTimer = setTimeout(() => {
      if (!this.styleReady && this.mode === 'tiles') this.fallBack();
    }, this.options.styleTimeoutMs ?? 10_000);
  }

  private fallBack(): void {
    if (this.destroyed || this.mode === 'fallback') return;
    this.mode = 'fallback';
    this.options.onStatus('fallback');
    this.loadFallbackStyle();
  }

  private readonly onStyleLoad = (): void => {
    clearTimeout(this.styleTimer);
    this.styleReady = true;
    this.addOverlays();
    this.addPointOverlay();
    this.applyLayerVisibility();
    this.options.onStatus(this.mode === 'tiles' ? 'ready' : 'fallback');
  };

  private readonly onError = (event: { error: { message: string }; sourceId?: string }): void => {
    if (this.mode === 'fallback' || event.sourceId === REGION_SOURCE) return;
    // The style itself failed (network, blocked host, bad JSON): nothing to show without help.
    if (!this.styleReady) {
      this.fallBack();
      return;
    }
    if (event.sourceId === undefined) return;
    const now = Date.now();
    const windowMs = this.options.tileErrorWindowMs ?? 15_000;
    this.tileErrors = [...this.tileErrors.filter((t) => now - t < windowMs), now];
    if (this.tileErrors.length >= (this.options.tileErrorLimit ?? 4)) this.fallBack();
  };

  private readonly emitView = (): void => {
    this.options.onView({ zoom: this.map.getZoom(), bearing: this.map.getBearing() });
  };

  private addOverlays(): void {
    if (!this.regions) return;
    const map = this.map;
    const fallback = this.mode === 'fallback';
    const style = map.getStyle();
    for (const id of Object.values(REGION_LAYER_IDS)) {
      if (map.getLayer(id)) map.removeLayer(id);
    }
    if (map.getSource(REGION_SOURCE)) map.removeSource(REGION_SOURCE);
    map.addSource(REGION_SOURCE, { type: 'geojson', data: this.regions });
    const beforeId = fallback ? undefined : firstSymbolLayerId(style);
    for (const layer of regionLayers(this.readColors(), {
      fallback,
      visible: this.layers.regions,
    })) {
      map.addLayer(layer, beforeId);
    }
  }

  /** Points and trail sit above everything, including place names, so they stay visible. */
  private addPointOverlay(): void {
    const map = this.map;
    const data = {
      [ACCURACY_SOURCE]: accuracyFeatures(this.overlay.points),
      [TRAIL_SOURCE]: trailFeature(this.overlay.trail),
      [POINT_SOURCE]: pointFeatures(this.overlay.points),
    };
    const existing = map.getSource<GeoJSONSource>(POINT_SOURCE);
    if (existing) {
      for (const [id, collection] of Object.entries(data)) {
        void map.getSource<GeoJSONSource>(id)?.setData(collection);
      }
      return;
    }
    for (const [id, collection] of Object.entries(data)) {
      map.addSource(id, { type: 'geojson', data: collection });
    }
    for (const layer of overlayLayers(this.readColors())) map.addLayer(layer);
  }

  private applyLayerVisibility(): void {
    const map = this.map;
    const set = (id: string, on: boolean): void => {
      if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
    };
    for (const id of Object.values(REGION_LAYER_IDS)) set(id, this.layers.regions);
    const roadIds = this.mode === 'tiles' ? roadLayerIds(map.getStyle()) : [];
    for (const id of roadIds) set(id, this.layers.roads);
    const visible = (id: string): boolean =>
      map.getLayer(id) !== undefined && map.getLayoutProperty(id, 'visibility') !== 'none';
    this.options.onLayersApplied?.({
      regions: visible(REGION_LAYER_IDS.fill),
      roads: roadIds.length > 0 && roadIds.every(visible),
      roadLayerCount: roadIds.length,
    });
  }
}
