import { ChevronDown } from 'lucide-react';
import type { ReactNode, Ref, SelectHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';
import { fieldControlClass } from './input';

/**
 * Native select, styled. Native keeps full keyboard, screen-reader and mobile picker support
 * without a custom listbox.
 */
export function Select({
  className,
  children,
  ref,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & {
  ref?: Ref<HTMLSelectElement> | undefined;
}): ReactNode {
  return (
    <span className={cn('relative block', className)}>
      <select
        ref={ref}
        className={cn(fieldControlClass, 'h-11 appearance-none pr-9 md:h-10')}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted"
      />
    </span>
  );
}
