'use client';

import { Search, ShieldCheck, Square } from 'lucide-react';
import type { ReactNode } from 'react';
import { GHANA_REGIONS, GHANA_VIEWBOX } from './ghana-shape';
import { useTilt } from './use-tilt';

/** Where the illustration's beacon sits, in GHANA_VIEWBOX units. Decorative, not a real location. */
const BEACON = { x: 246, y: 450 };

/**
 * Landing hero illustration: a tilted 3D map of Ghana's regions with floating cards that show
 * what each tool returns. Purely decorative (one image label for screen readers); every value
 * shown is an example, never data.
 */
export function HeroScene({
  compact = false,
}: {
  /** Smaller scene with fewer cards, for the sign-in and register side panel. */
  compact?: boolean;
}): ReactNode {
  const { ref, onPointerMove, onPointerLeave } = useTilt<HTMLDivElement>(7);
  return (
    <div
      ref={ref}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      className={compact ? 'lp-stage lp-stage-compact' : 'lp-stage'}
      role="img"
      aria-label="Illustration: a map of Ghana's regions with example cards for a number lookup, a report signal and a location share you control."
    >
      <div className="lp-world" aria-hidden="true">
        <div className="lp-glow" />
        <div className="lp-plane">
          <div className="lp-grid" />
          <svg viewBox={GHANA_VIEWBOX} className="lp-map" fill="none">
            <defs>
              <linearGradient id="lp-map-fill" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="var(--primary-fg)" stopOpacity="0.2" />
                <stop offset="1" stopColor="var(--accent-fg)" stopOpacity="0.12" />
              </linearGradient>
            </defs>
            {GHANA_REGIONS.map((region, i) => (
              <path
                key={region.name}
                d={region.d}
                pathLength={1}
                className="lp-region"
                style={{ animationDelay: `${String(0.15 + i * 0.06)}s` }}
              />
            ))}
            <g
              className="lp-beacon"
              transform={`translate(${String(BEACON.x)} ${String(BEACON.y)})`}
            >
              <circle r="26" className="lp-ping" />
              <circle r="26" className="lp-ping lp-ping-2" />
              <circle r="7" className="lp-dot" />
            </g>
          </svg>
        </div>

        <div className="lp-float lp-card-lookup">
          <div className="lp-chip">
            <Search className="size-3.5 text-primary-fg" />
            <span className="text-2xs font-semibold tracking-wide text-muted uppercase">
              Number lookup
            </span>
          </div>
          <p className="mt-1.5 font-mono text-md font-semibold">024 000 0000</p>
          <dl className="mt-2 grid gap-1 text-xs">
            <div className="flex justify-between gap-4">
              <dt className="text-muted">Originally assigned</dt>
              <dd className="font-medium">MTN Ghana · 024</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted">Current carrier</dt>
              <dd className="font-medium">Not available</dd>
            </div>
          </dl>
        </div>

        <div className="lp-float lp-card-signal">
          <ShieldCheck className="size-4 text-primary-fg" />
          <span className="text-xs font-semibold">No moderated reports</span>
        </div>

        <div className="lp-float lp-card-share">
          <span className="size-2 shrink-0 animate-pulse-dot rounded-full bg-primary-fg" />
          <span className="text-xs">
            <strong>Sharing with Ama</strong>
            <span className="text-muted"> · 52 min left</span>
          </span>
          <span className="ml-1 inline-flex h-6 items-center gap-1 rounded-sm bg-danger-fill px-2 text-2xs font-semibold text-white">
            <Square className="size-2.5" />
            Stop
          </span>
        </div>

        <div className="lp-float lp-card-beacon">
          <span className="text-2xs font-semibold">Your device</span>
          <span className="text-2xs text-muted">shared by choice</span>
        </div>
      </div>
    </div>
  );
}
