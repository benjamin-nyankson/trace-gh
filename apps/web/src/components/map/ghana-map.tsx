'use client';

import 'maplibre-gl/dist/maplibre-gl.css';
import { MapPinOff, RefreshCw } from 'lucide-react';
import {
  Fragment,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useTheme } from '@/components/theme/theme-toggle';
import { cn } from '@/lib/cn';
import {
  createMapAdapter,
  type AppliedLayers,
  type MapAdapter,
  type MapStatus,
  type MapViewState,
} from '@/lib/map/adapter';
import { MAP_ATTRIBUTION, REGIONS_URL, type Bounds } from '@/lib/map/config';
import type { MapPoint } from '@/lib/map/style';
import { buildPlaceIndex, type RegionCollection } from '@/lib/map/places';
import { readTheme } from '@/lib/theme';
import { useUiStore } from '@/stores/ui-store';
import { MapControls } from './map-controls';
import { MapLayersMenu } from './map-layers';
import { MapAttribution, MapLegend, type LegendItem } from './map-legend';
import { PlaceSearch } from './place-search';

const DEFAULT_LEGEND: readonly LegendItem[] = [
  {
    key: 'region',
    label: 'Region boundary',
    swatch: <span aria-hidden="true" className="inline-block h-0 w-4 border-t-2 border-muted" />,
  },
];

function isRegionCollection(value: unknown): value is RegionCollection {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as { type?: unknown; features?: unknown };
  return v.type === 'FeatureCollection' && Array.isArray(v.features) && v.features.length > 0;
}

const noopSubscribe = (): (() => void) => () => undefined;
const NO_POINTS: readonly MapPoint[] = [];
const NO_TRAIL: readonly [number, number][] = [];

/** Bounds around points and trail, padded so a single point isn't zoomed to street level. */
function boundsOf(points: readonly MapPoint[], trail: readonly [number, number][]): Bounds | null {
  const coords: [number, number][] = [
    ...points.map((p): [number, number] => [p.longitude, p.latitude]),
    ...trail,
  ];
  if (coords.length === 0) return null;
  const lngs = coords.map((c) => c[0]);
  const lats = coords.map((c) => c[1]);
  const pad = 0.01;
  return [
    Math.min(...lngs) - pad,
    Math.min(...lats) - pad,
    Math.max(...lngs) + pad,
    Math.max(...lats) + pad,
  ];
}

/**
 * Ghana map: MapLibre through the map adapter, OpenFreeMap tiles, local region outlines, layer
 * toggles, public-place search and an outlines-only fallback when tiles cannot be loaded.
 * Personal locations appear only when a screen passes points the viewer is authorised to see.
 */
export function GhanaMap({
  label = 'Map of Ghana',
  legend = DEFAULT_LEGEND,
  search = true,
  points = NO_POINTS,
  trail = NO_TRAIL,
  fitKey,
  overlayNote,
  className,
}: {
  label?: string;
  legend?: readonly LegendItem[];
  search?: boolean;
  /** Locations the viewer is authorised to see (screens list them in text beside the map). */
  points?: readonly MapPoint[];
  /** The owner's own opt-in trail, oldest first, as [longitude, latitude]. */
  trail?: readonly [number, number][];
  /** When this value changes, the view fits the points and trail. */
  fitKey?: string;
  /** Short note drawn over the map (for example "No shared locations right now"). */
  overlayNote?: ReactNode;
  className?: string;
}): ReactNode {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const adapterRef = useRef<MapAdapter | null>(null);
  const regionsRef = useRef<RegionCollection | undefined>(undefined);
  const overlayRef = useRef({ points, trail });
  const helpId = useId();
  const theme = useTheme();
  const layers = useUiStore((s) => s.mapLayers);
  const [status, setStatus] = useState<MapStatus>('loading');
  const [view, setView] = useState<MapViewState>({ zoom: 0, bearing: 0 });
  const [applied, setApplied] = useState<AppliedLayers | null>(null);
  const [regions, setRegions] = useState<RegionCollection | undefined>(undefined);
  const [regionsFailed, setRegionsFailed] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const canFullscreen = useSyncExternalStore(
    noopSubscribe,
    () => document.fullscreenEnabled,
    () => false,
  );
  const placeIndex = useMemo(() => (regions ? buildPlaceIndex(regions) : undefined), [regions]);

  // Create the map once. Theme and layers are read at creation and then pushed by the effects below.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let cancelled = false;
    void createMapAdapter({
      container,
      theme: readTheme(),
      layers: useUiStore.getState().mapLayers,
      onStatus: setStatus,
      onView: setView,
      onLayersApplied: setApplied,
    }).then((adapter) => {
      if (cancelled) {
        adapter.destroy();
        return;
      }
      adapterRef.current = adapter;
      // Catch up on anything that changed while MapLibre was loading.
      adapter.setLayers(useUiStore.getState().mapLayers);
      adapter.setTheme(readTheme());
      if (regionsRef.current) adapter.setRegions(regionsRef.current);
      adapter.setOverlay(overlayRef.current);
      const b = boundsOf(overlayRef.current.points, overlayRef.current.trail);
      if (b) adapter.fitBounds(b);
    });
    return () => {
      cancelled = true;
      adapterRef.current?.destroy();
      adapterRef.current = null;
    };
  }, []);

  // Region outlines come from our own origin (public/data), never from the tile provider.
  useEffect(() => {
    const controller = new AbortController();
    fetch(REGIONS_URL, { signal: controller.signal })
      .then((res) =>
        res.ok ? res.json() : Promise.reject(new Error(`HTTP ${String(res.status)}`)),
      )
      .then((data: unknown) => {
        if (!isRegionCollection(data)) throw new Error('Invalid region data');
        regionsRef.current = data;
        setRegions(data);
        adapterRef.current?.setRegions(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setRegionsFailed(true);
      });
    return () => {
      controller.abort();
    };
  }, []);

  useEffect(() => {
    if (theme) adapterRef.current?.setTheme(theme);
  }, [theme]);

  useEffect(() => {
    overlayRef.current = { points, trail };
    adapterRef.current?.setOverlay({ points, trail });
  }, [points, trail]);

  useEffect(() => {
    if (fitKey === undefined) return;
    const b = boundsOf(overlayRef.current.points, overlayRef.current.trail);
    if (b) adapterRef.current?.fitBounds(b);
  }, [fitKey]);

  useEffect(() => {
    adapterRef.current?.setLayers(layers);
  }, [layers]);

  // Shared with the sidebar layer list, which disables Roads while the base map is offline.
  const setMapBaseOffline = useUiStore((s) => s.setMapBaseOffline);
  useEffect(() => {
    setMapBaseOffline(status === 'fallback');
  }, [status, setMapBaseOffline]);
  useEffect(
    () => () => {
      setMapBaseOffline(false);
    },
    [setMapBaseOffline],
  );

  useEffect(() => {
    const onChange = (): void => {
      setFullscreen(document.fullscreenElement === wrapperRef.current);
      adapterRef.current?.resize();
    };
    document.addEventListener('fullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
    };
  }, []);

  const toggleFullscreen = (): void => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void wrapperRef.current?.requestFullscreen();
  };

  const offline = status === 'fallback';
  return (
    <div
      ref={wrapperRef}
      role="region"
      aria-label={label}
      aria-describedby={helpId}
      data-map-status={status}
      data-zoom={view.zoom.toFixed(2)}
      data-bearing={view.bearing.toFixed(1)}
      data-regions-visible={applied ? String(applied.regions) : undefined}
      data-roads-visible={applied ? String(applied.roads) : undefined}
      data-point-count={points.length}
      className={cn(
        'relative isolate min-h-80 overflow-hidden rounded-lg border border-border bg-inset',
        fullscreen && 'rounded-none border-0',
        className,
      )}
    >
      {/* MapLibre sets position: relative on its container, so it gets its own sized box. */}
      <div className="absolute inset-0">
        <div ref={containerRef} className="size-full" />
      </div>
      <p id={helpId} className="sr-only">
        Use the map buttons to zoom, turn the map back to north, or show all of Ghana. When the map
        itself has focus, arrow keys move it, plus and minus zoom, and Shift with the arrow keys
        rotates it.{' '}
        {points.length === 0
          ? "The map shows no one's location."
          : 'Locations on the map are also listed in text on this page.'}
      </p>

      {status === 'unsupported' ? (
        <div className="absolute inset-0 grid place-items-center p-6 text-center">
          <div className="flex max-w-sm flex-col items-center gap-2">
            <MapPinOff aria-hidden="true" className="size-6 text-muted" />
            <p className="font-semibold">This browser can&apos;t show the map</p>
            <p className="text-sm text-muted">
              The map needs WebGL, which is turned off or not supported here. Everything else on
              this page still works.
            </p>
          </div>
        </div>
      ) : (
        <>
          <MapControls
            onZoomIn={() => adapterRef.current?.zoomIn()}
            onZoomOut={() => adapterRef.current?.zoomOut()}
            onResetBearing={() => adapterRef.current?.resetNorth()}
            onResetView={() => adapterRef.current?.fitGhana()}
            {...(canFullscreen ? { onFullscreen: toggleFullscreen } : {})}
            bearing={view.bearing}
            fullscreen={fullscreen}
            extra={<MapLayersMenu />}
          />
          <div className="absolute top-2.5 right-2.5 left-14 z-4 flex flex-col items-end gap-2 md:left-auto md:w-72">
            {search ? (
              <PlaceSearch
                index={placeIndex}
                onSelect={(place) => adapterRef.current?.fitBounds(place.bounds)}
                className="w-full"
              />
            ) : null}
            {offline ? (
              <Banner
                tone="warn"
                title="Base map unavailable"
                className="w-full py-2 text-sm shadow-md"
                action={
                  <Button size="sm" onClick={() => adapterRef.current?.retry()}>
                    <RefreshCw aria-hidden="true" />
                    Retry
                  </Button>
                }
              >
                Showing region outlines only. Roads and place names return when the map service can
                be reached.
              </Banner>
            ) : null}
            {regionsFailed ? (
              <Banner tone="warn" className="w-full py-2 text-sm shadow-md">
                Region outlines could not be loaded.
              </Banner>
            ) : null}
          </div>
          {overlayNote ? (
            <div className="pointer-events-none absolute inset-x-0 top-1/2 z-3 flex -translate-y-1/2 justify-center px-6">
              <p className="rounded-md border border-border bg-surface/90 px-3 py-2 text-center text-sm text-muted shadow-md">
                {overlayNote}
              </p>
            </div>
          ) : null}
          <MapLegend items={legend} />
        </>
      )}

      {status === 'loading' ? (
        <div
          role="status"
          className="pointer-events-none absolute inset-0 z-2 grid place-items-center bg-inset/70"
        >
          <span className="sr-only">Loading map…</span>
          <Skeleton className="h-2/3 w-2/3 max-w-md rounded-lg" />
        </div>
      ) : null}

      <MapAttribution>
        {MAP_ATTRIBUTION.map((a, i) => (
          <Fragment key={a.href}>
            {i > 0 ? ' · ' : null}
            <a href={a.href} target="_blank" rel="noreferrer" className="text-muted underline">
              {a.label}
            </a>
          </Fragment>
        ))}
      </MapAttribution>
    </div>
  );
}
