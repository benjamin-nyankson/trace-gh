import { Compass, Expand, LocateFixed, Minus, Plus, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

interface ControlButton {
  label: string;
  icon: LucideIcon;
  onClick: () => void;
}

/**
 * Map control stack (zoom, compass, reset to Ghana, fullscreen). Map rendering itself arrives with
 * MapLibre in Phase 5; these controls are map-library agnostic and take callbacks.
 */
export function MapControls({
  onZoomIn,
  onZoomOut,
  onResetBearing,
  onResetView,
  onFullscreen,
}: {
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetBearing?: () => void;
  onResetView: () => void;
  onFullscreen?: () => void;
}): ReactNode {
  const groups: ControlButton[][] = [
    [
      { label: 'Zoom in', icon: Plus, onClick: onZoomIn },
      { label: 'Zoom out', icon: Minus, onClick: onZoomOut },
    ],
    [
      ...(onResetBearing ? [{ label: 'Reset north', icon: Compass, onClick: onResetBearing }] : []),
      { label: 'Show all of Ghana', icon: LocateFixed, onClick: onResetView },
      ...(onFullscreen ? [{ label: 'Full screen', icon: Expand, onClick: onFullscreen }] : []),
    ],
  ];
  return (
    <div
      role="group"
      aria-label="Map controls"
      className="absolute top-2.5 left-2.5 z-3 flex flex-col gap-1.5"
    >
      {groups.map((g, gi) => (
        <div
          key={gi}
          className="flex flex-col divide-y divide-border overflow-hidden rounded-md border border-border bg-surface"
        >
          {g.map(({ label, icon: Icon, onClick }) => (
            <button
              key={label}
              type="button"
              aria-label={label}
              title={label}
              onClick={onClick}
              className="grid size-8 place-items-center text-text hover:bg-inset"
            >
              <Icon aria-hidden="true" className="size-4" />
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}
