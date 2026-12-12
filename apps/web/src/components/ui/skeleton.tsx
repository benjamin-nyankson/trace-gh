import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** Loading placeholder. Wrap groups in an element with aria-busy and a visible or sr-only label. */
export function Skeleton({ className, ...props }: HTMLAttributes<HTMLDivElement>): ReactNode {
  return (
    <div
      aria-hidden="true"
      className={cn('animate-skel rounded-sm bg-skel', className)}
      {...props}
    />
  );
}
