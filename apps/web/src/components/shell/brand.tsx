import type { ReactNode } from 'react';
import { APP_NAME } from '@tracegh/constants';
import { cn } from '@/lib/cn';

export function Brand({
  showText = true,
  className,
}: {
  showText?: boolean;
  className?: string;
}): ReactNode {
  return (
    <span className={cn('flex items-center gap-2.5 text-text', className)}>
      <span
        aria-hidden="true"
        className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary text-md font-bold text-white"
      >
        T
      </span>
      {showText ? (
        <span className="flex flex-col leading-tight">
          <span className="text-[15px] font-bold tracking-tight">{APP_NAME}</span>
          <span className="text-xs text-muted">Lookup · Safety · Consent</span>
        </span>
      ) : (
        <span className="sr-only">{APP_NAME}</span>
      )}
    </span>
  );
}
