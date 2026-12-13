import type { ReactNode } from 'react';
import type { SimulationFrame, SyntheticTower } from '@tracegh/validators';
import { cn } from '@/lib/cn';

// The grid is 100 × 100 units; the view adds margin on the sides to fill a wide stage.
const VIEW = { x: -30, y: -4, width: 160, height: 108 } as const;
const GRID_LINES = Array.from({ length: 33 }, (_, i) => -30 + i * 5);

/**
 * Draws one frame of a synthetic scenario on a made-up grid: fictional towers with dashed
 * coverage circles, and fictional devices with their true position (hollow dot), the
 * illustrative estimate and its uncertainty ellipse. Deliberately not a map: no basemap,
 * no place names and no real scale, with a SIMULATION watermark and SYNTHETIC tag.
 */
export function LabMap({
  towers,
  frame,
  selectedDevice,
  className,
}: {
  towers: readonly SyntheticTower[];
  frame: SimulationFrame;
  selectedDevice?: string | null;
  className?: string;
}): ReactNode {
  const summary = `Synthetic simulation, tick ${String(frame.tick)} of ${String(frame.ticks)}: ${String(towers.length)} fictional towers and ${String(frame.devices.length)} fictional devices on a made-up grid.`;
  return (
    <figure
      data-testid="lab-map"
      className={cn(
        'relative m-0 min-h-[320px] overflow-hidden rounded-lg border-2 border-dashed border-[color-mix(in_oklab,var(--sim)_60%,var(--border))] bg-lab-bg md:min-h-[460px]',
        className,
      )}
    >
      <svg
        role="img"
        aria-label={summary}
        viewBox={`${String(VIEW.x)} ${String(VIEW.y)} ${String(VIEW.width)} ${String(VIEW.height)}`}
        preserveAspectRatio="xMidYMid meet"
        className="absolute inset-0 size-full"
      >
        <g aria-hidden="true">
          {GRID_LINES.map((v) => (
            <line
              key={`v${String(v)}`}
              x1={v}
              y1={VIEW.y}
              x2={v}
              y2={VIEW.y + VIEW.height}
              stroke={v % 25 === 0 ? 'var(--lab-grid2)' : 'var(--lab-grid)'}
              strokeWidth={0.15}
            />
          ))}
          {GRID_LINES.filter((v) => v >= VIEW.y && v <= VIEW.y + VIEW.height).map((v) => (
            <line
              key={`h${String(v)}`}
              x1={VIEW.x}
              y1={v}
              x2={VIEW.x + VIEW.width}
              y2={v}
              stroke={v % 25 === 0 ? 'var(--lab-grid2)' : 'var(--lab-grid)'}
              strokeWidth={0.15}
            />
          ))}
        </g>
        <g data-testid="lab-towers">
          {towers.map((t) => (
            <g key={t.label} data-label={t.label}>
              <circle
                cx={t.x}
                cy={t.y}
                r={t.radius}
                fill="var(--sim)"
                fillOpacity={0.06}
                stroke="var(--sim)"
                strokeDasharray="1.2 1"
                strokeWidth={0.3}
              />
              <path
                d={`M${String(t.x)} ${String(t.y - 2.2)} L${String(t.x + 1.9)} ${String(t.y + 1.4)} L${String(t.x - 1.9)} ${String(t.y + 1.4)} Z`}
                fill="var(--sim)"
              />
              <text
                x={t.x + 2.6}
                y={t.y + 0.8}
                fontSize={2.4}
                fontWeight={600}
                fill="var(--lab-text)"
              >
                {t.label}
              </text>
            </g>
          ))}
        </g>
        <g data-testid="lab-devices">
          {frame.devices.map((d) => {
            const selected = d.label === selectedDevice;
            const label = d.estimate ?? d.truePosition;
            return (
              <g
                key={d.label}
                data-label={d.label}
                data-x={d.truePosition.x}
                data-y={d.truePosition.y}
              >
                {d.trail.length > 0 ? (
                  <polyline
                    points={[...d.trail, d.truePosition]
                      .map((p) => `${String(p.x)},${String(p.y)}`)
                      .join(' ')}
                    fill="none"
                    stroke="var(--accent-fg)"
                    strokeOpacity={0.5}
                    strokeWidth={0.35}
                    strokeDasharray="0.6 0.8"
                  />
                ) : null}
                {d.estimate ? (
                  <>
                    <ellipse
                      cx={d.estimate.x}
                      cy={d.estimate.y}
                      rx={d.estimate.rx}
                      ry={d.estimate.ry}
                      transform={`rotate(${String(d.estimate.rotationDeg)} ${String(d.estimate.x)} ${String(d.estimate.y)})`}
                      fill="var(--accent-fg)"
                      fillOpacity={selected ? 0.18 : 0.1}
                      stroke="var(--accent-fg)"
                      strokeOpacity={0.7}
                      strokeWidth={selected ? 0.5 : 0.3}
                    />
                    <circle
                      cx={d.estimate.x}
                      cy={d.estimate.y}
                      r={1.1}
                      fill="var(--accent-fg)"
                      stroke="var(--lab-bg)"
                      strokeWidth={0.4}
                    />
                  </>
                ) : null}
                <circle
                  cx={d.truePosition.x}
                  cy={d.truePosition.y}
                  r={0.9}
                  fill="none"
                  stroke="var(--lab-text)"
                  strokeWidth={0.3}
                />
                <text
                  x={label.x + 1.8}
                  y={label.y - 1.6}
                  fontSize={2.2}
                  fontWeight={600}
                  fill="var(--lab-text)"
                >
                  {d.label}
                  {d.estimate ? '' : ' (no coverage)'}
                </text>
              </g>
            );
          })}
        </g>
      </svg>
      <div
        aria-hidden="true"
        data-testid="lab-watermark"
        className="pointer-events-none absolute inset-0 grid -rotate-[18deg] place-items-center text-[clamp(36px,8vw,72px)] font-extrabold tracking-[0.2em] text-lab-text opacity-[0.07]"
      >
        SIMULATION
      </div>
      <span className="absolute top-2.5 left-2.5 rounded-md bg-sim-fill px-2 py-1 text-xs font-bold tracking-[0.05em] text-white">
        SYNTHETIC
      </span>
      <figcaption className="absolute bottom-2.5 left-2.5 grid gap-1 text-xs text-lab-text">
        <span className="rounded bg-[color-mix(in_oklab,var(--lab-bg)_85%,transparent)] px-1.5 py-0.5">
          Grid square = 5 units · not to any real scale
        </span>
      </figcaption>
      <ul
        aria-label="Legend"
        className="absolute right-2.5 bottom-2.5 grid gap-1 rounded-md border border-lab-grid2 bg-[color-mix(in_oklab,var(--lab-bg)_88%,transparent)] px-2.5 py-2 text-xs text-lab-text max-md:hidden"
      >
        <LegendRow
          swatch={
            <i className="block size-2.5 bg-sim [clip-path:polygon(50%_0,100%_100%,0_100%)]" />
          }
        >
          Fictional tower
        </LegendRow>
        <LegendRow
          swatch={
            <i className="block size-2.5 rounded-full border-[1.5px] border-dashed border-sim" />
          }
        >
          Coverage (illustrative)
        </LegendRow>
        <LegendRow swatch={<i className="block size-2.5 rounded-full bg-accent-fg" />}>
          Estimated position
        </LegendRow>
        <LegendRow
          swatch={
            <i className="block size-2.5 rounded-full border border-accent-fg bg-accent-fg/15" />
          }
        >
          Uncertainty (illustrative)
        </LegendRow>
        <LegendRow
          swatch={<i className="block size-2.5 rounded-full border-[1.5px] border-lab-text" />}
        >
          True position (lab only)
        </LegendRow>
      </ul>
    </figure>
  );
}

function LegendRow({ swatch, children }: { swatch: ReactNode; children: ReactNode }): ReactNode {
  return (
    <li className="flex items-center gap-2">
      <span aria-hidden="true">{swatch}</span>
      {children}
    </li>
  );
}
