'use client';

import { ChevronDown } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';

export interface LegendItem {
  key: string;
  label: ReactNode;
  /** A small swatch element (dot, ring, dashed line). */
  swatch: ReactNode;
}

/** Collapsible map legend: open on desktop, closed by default below 768px (approved Overview rule).
 * Sits higher on phones, where the attribution wraps to two lines. */
export function MapLegend({
  items,
  title = 'Legend',
}: {
  items: readonly LegendItem[];
  title?: string;
}): ReactNode {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (ref.current && window.matchMedia('(max-width: 767px)').matches) ref.current.open = false;
  }, []);
  return (
    <details
      ref={ref}
      open
      className="group absolute right-2.5 bottom-11 z-3 md:bottom-7.5 grid gap-1.5 rounded-md border border-border bg-surface/94 px-2.5 py-2 text-sm md:min-w-44"
    >
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 font-semibold [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDown
          aria-hidden="true"
          className="size-3.5 transition-transform group-open:rotate-180"
        />
      </summary>
      <ul className="mt-1.5 grid gap-1.5">
        {items.map((it) => (
          <li key={it.key} className="flex items-center gap-2">
            {it.swatch}
            <span>{it.label}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

export function MapAttribution({ children }: { children: ReactNode }): ReactNode {
  return (
    <div className="absolute inset-x-0 bottom-0 z-2 bg-inset/88 px-2.5 py-1 text-[10.5px] text-muted">
      {children}
    </div>
  );
}
