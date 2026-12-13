'use client';

import type { ReactNode } from 'react';
import { Pie, PieChart } from 'recharts';

export interface DonutSlice {
  key: string;
  label: string;
  value: number;
  /** CSS colour (a design token variable). */
  color: string;
  icon?: ReactNode;
}

/**
 * Donut with a full text legend (label, count and share), so it reads without colour. The
 * chart itself is decorative to screen readers; the legend carries the numbers.
 */
export function Donut({
  slices,
  label,
  centre,
}: {
  slices: readonly DonutSlice[];
  label: string;
  centre?: ReactNode;
}): ReactNode {
  const total = slices.reduce((sum, s) => sum + s.value, 0);
  return (
    // Side by side only when the card itself is wide enough; narrow cards stack.
    <div className="@container">
      <figure className="flex flex-col items-center gap-3 @[22rem]:flex-row @[22rem]:items-start">
        <div className="relative size-[116px] shrink-0" aria-hidden="true">
          <PieChart accessibilityLayer={false} width={116} height={116}>
            <Pie
              data={slices.map((s) => ({ name: s.label, value: s.value, fill: s.color }))}
              dataKey="value"
              rootTabIndex={-1}
              innerRadius={36}
              outerRadius={54}
              paddingAngle={slices.length > 1 ? 2 : 0}
              stroke="none"
              isAnimationActive={false}
            />
          </PieChart>
          <span className="absolute inset-0 grid place-items-center text-lg font-semibold">
            {centre ?? total}
          </span>
        </div>
        <figcaption className="w-full">
          <span className="sr-only">{label}</span>
          <ul className="grid gap-1.5">
            {slices.map((s) => (
              <li key={s.key} className="flex items-center gap-2 text-sm">
                <span className="flex shrink-0" style={{ color: s.color }}>
                  {s.icon}
                </span>
                <span className="min-w-0 flex-1">{s.label}</span>
                <b className="shrink-0 tabular-nums">{s.value}</b>
                <span className="w-10 shrink-0 text-right text-muted tabular-nums">
                  {total > 0 ? `${String(Math.round((s.value / total) * 100))}%` : '0%'}
                </span>
              </li>
            ))}
          </ul>
        </figcaption>
      </figure>
    </div>
  );
}
