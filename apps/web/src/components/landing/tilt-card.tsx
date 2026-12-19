'use client';

import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { useTilt } from './use-tilt';

/** Card that tilts toward the pointer with a soft spotlight. Static for touch and reduced motion. */
export function TiltCard({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}): ReactNode {
  const { ref, onPointerMove, onPointerLeave } = useTilt<HTMLDivElement>(5);
  return (
    <div
      ref={ref}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      className={cn('lp-tilt', className)}
    >
      <div className="lp-tilt-inner">{children}</div>
    </div>
  );
}
