import type * as MapLibre from 'maplibre-gl';

export type MapLibreModule = typeof MapLibre;

let loading: Promise<MapLibreModule> | undefined;

/**
 * Loads MapLibre in the browser only (it needs WebGL and a worker). The worker is emitted by the
 * bundler as a static asset from our own origin, so no third-party script is loaded.
 */
export function loadMapLibre(): Promise<MapLibreModule> {
  loading ??= import('maplibre-gl').then((mod) => {
    mod.setWorkerUrl(new URL('maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url).href);
    return mod;
  });
  return loading;
}
