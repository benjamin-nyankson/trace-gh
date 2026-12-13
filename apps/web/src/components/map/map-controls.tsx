import { Compass, Expand, LocateFixed, Minus, Plus, Shrink, type LucideIcon } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';

interface ControlButton {
  label: string;
  icon: LucideIcon;
  onClick: () => void;
  iconStyle?: CSSProperties;
}

/**
 * Map control stack (zoom, compass, reset to Ghana, fullscreen). Library agnostic: it takes
 * callbacks, and GhanaMap wires them to the map adapter.
 */
export function MapControls({
  onZoomIn,
  onZoomOut,
  onResetBearing,
  onResetView,
  onFullscreen,
  bearing = 0,
  fullscreen = false,
  extra,
}: {
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetBearing?: () => void;
  onResetView: () => void;
  onFullscreen?: () => void;
  /** Map rotation in degrees; the compass needle turns with it. */
  bearing?: number;
  fullscreen?: boolean;
  /** Extra control group under the stack (for example the layers menu on small screens). */
  extra?: ReactNode;
}): ReactNode {
  const groups: ControlButton[][] = [
    [
      { label: 'Zoom in', icon: Plus, onClick: onZoomIn },
      { label: 'Zoom out', icon: Minus, onClick: onZoomOut },
    ],
    [
      ...(onResetBearing
        ? [
            {
              label: 'Reset north',
              icon: Compass,
              onClick: onResetBearing,
              iconStyle: { transform: `rotate(${String(-bearing - 45)}deg)` },
            },
          ]
        : []),
      { label: 'Show all of Ghana', icon: LocateFixed, onClick: onResetView },
      ...(onFullscreen
        ? [
            {
              label: fullscreen ? 'Exit full screen' : 'Full screen',
              icon: fullscreen ? Shrink : Expand,
              onClick: onFullscreen,
            },
          ]
        : []),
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
          {g.map(({ label, icon: Icon, onClick, iconStyle }) => (
            <button
              key={label}
              type="button"
              aria-label={label}
              title={label}
              onClick={onClick}
              className="grid size-8 place-items-center text-text hover:bg-inset"
            >
              <Icon aria-hidden="true" className="size-4" style={iconStyle} />
            </button>
          ))}
        </div>
      ))}
      {extra}
    </div>
  );
}
