'use client';

import { Layers, Lock } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { useUiStore, type MapLayerId } from '@/stores/ui-store';

interface LayerOption {
  id: MapLayerId | 'satellite' | 'terrain';
  label: string;
  /** Why the layer cannot be used, when it cannot. */
  unavailable?: string;
}

const SATELLITE_REASON = 'Not available: no free licensed satellite imagery is configured.';
const TERRAIN_REASON = 'Not available: no free licensed terrain data is configured.';

function useLayerOptions(offline: boolean): LayerOption[] {
  return [
    { id: 'regions', label: 'Regions' },
    offline
      ? { id: 'roads', label: 'Roads', unavailable: 'Not available while the base map is offline.' }
      : { id: 'roads', label: 'Roads' },
    { id: 'satellite', label: 'Satellite', unavailable: SATELLITE_REASON },
    { id: 'terrain', label: 'Terrain', unavailable: TERRAIN_REASON },
  ];
}

/** Checkbox list of map layers. Unavailable layers stay visible, disabled, with the reason. */
export function MapLayerList({ className }: { className?: string }): ReactNode {
  const layers = useUiStore((s) => s.mapLayers);
  const offline = useUiStore((s) => s.mapBaseOffline);
  const setMapLayer = useUiStore((s) => s.setMapLayer);
  const baseId = useId();
  return (
    <ul className={cn('flex flex-col', className)}>
      {useLayerOptions(offline).map((opt) => {
        const id = `${baseId}-${opt.id}`;
        const reasonId = `${id}-why`;
        const toggleable =
          opt.unavailable === undefined && (opt.id === 'regions' || opt.id === 'roads');
        return (
          <li key={opt.id}>
            <label
              htmlFor={id}
              title={opt.unavailable}
              className={cn(
                'flex min-h-[30px] items-center gap-2.5 rounded-md px-1.5',
                toggleable ? 'cursor-pointer hover:bg-text/7' : 'cursor-not-allowed text-muted',
              )}
            >
              <input
                id={id}
                type="checkbox"
                className="size-4 shrink-0 accent-primary"
                disabled={!toggleable}
                aria-describedby={opt.unavailable ? reasonId : undefined}
                checked={toggleable ? layers[opt.id as MapLayerId] : false}
                onChange={(e) => {
                  if (toggleable) setMapLayer(opt.id as MapLayerId, e.target.checked);
                }}
              />
              <span>{opt.label}</span>
              {opt.unavailable ? <Lock aria-hidden="true" className="ml-auto size-3.5" /> : null}
            </label>
            {opt.unavailable ? (
              <span id={reasonId} className="sr-only">
                {opt.unavailable}
              </span>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

/** Sidebar section "Map layers" (desktop sidebar and the mobile drawer). */
export function MapLayersSection(): ReactNode {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-1">
      <div className="mx-1 mb-1 h-px bg-border" />
      <h2
        id={headingId}
        className="mx-1.5 my-1 text-xs font-semibold tracking-[0.06em] text-muted uppercase"
      >
        Map layers
      </h2>
      <MapLayerList />
    </section>
  );
}

/**
 * In-map layers menu for tablets, where the sidebar is an icon rail without the layer list.
 * Hidden from 1024px up, where the sidebar shows the layers.
 */
export function MapLayersMenu(): ReactNode {
  return (
    <details className="group relative lg:hidden">
      <summary
        aria-label="Map layers"
        title="Map layers"
        className="grid size-8 cursor-pointer list-none place-items-center rounded-md border border-border bg-surface text-text hover:bg-inset [&::-webkit-details-marker]:hidden"
      >
        <Layers aria-hidden="true" className="size-4" />
      </summary>
      <div className="absolute top-0 left-10 w-52 rounded-md border border-border bg-surface p-1.5 text-sm shadow-lg">
        <p className="px-1.5 pt-0.5 pb-1 text-xs font-semibold tracking-[0.06em] text-muted uppercase">
          Map layers
        </p>
        <MapLayerList />
      </div>
    </details>
  );
}
