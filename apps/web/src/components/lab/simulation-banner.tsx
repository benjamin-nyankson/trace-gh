import { FlaskConical } from 'lucide-react';
import type { ReactNode } from 'react';
import { SIMULATION_NOTICE, SIMULATION_WATERMARK } from '@tracegh/constants';

/** Sticky, striped banner on every lab screen so the lab can't be mistaken for real data. */
export function SimulationBanner(): ReactNode {
  return (
    <div
      role="note"
      aria-label="Synthetic simulation"
      className="sticky top-0 z-20 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg px-3.5 py-2.5 text-white [background:repeating-linear-gradient(135deg,var(--sim-fill)_0_14px,color-mix(in_oklab,var(--sim-fill)_82%,#000)_14px_28px)]"
    >
      <span className="inline-flex items-center gap-1.5 text-sm font-extrabold tracking-[0.08em]">
        <FlaskConical aria-hidden="true" className="size-4" />
        {SIMULATION_WATERMARK}
      </span>
      <span className="text-sm">{SIMULATION_NOTICE}</span>
    </div>
  );
}
