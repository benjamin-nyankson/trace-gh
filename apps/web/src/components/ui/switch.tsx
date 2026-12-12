'use client';

import { Switch as SwitchPrimitive } from 'radix-ui';
import { useId, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface SwitchProps {
  label: ReactNode;
  description?: ReactNode;
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
}

/** On/off setting. The state is also written as text ("On"/"Off") so it is not colour alone. */
export function Switch({
  label,
  description,
  className,
  disabled,
  ...rootProps
}: SwitchProps): ReactNode {
  const id = useId();
  const descId = description ? `${id}-desc` : undefined;
  return (
    <div className={cn('flex items-start justify-between gap-4', className)}>
      <div className="flex flex-col gap-0.5">
        <label htmlFor={id} className={cn('font-medium', disabled && 'text-muted')}>
          {label}
        </label>
        {description ? (
          <span id={descId} className="text-sm text-muted">
            {description}
          </span>
        ) : null}
      </div>
      <SwitchPrimitive.Root
        id={id}
        aria-describedby={descId}
        disabled={disabled}
        className={cn(
          'group relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border border-border-strong bg-inset transition-colors',
          'data-[state=checked]:border-primary data-[state=checked]:bg-primary',
          'disabled:cursor-not-allowed disabled:opacity-60',
        )}
        {...rootProps}
      >
        <SwitchPrimitive.Thumb className="block size-4.5 translate-x-0.5 rounded-full bg-muted shadow transition-transform data-[state=checked]:translate-x-[22px] data-[state=checked]:bg-white" />
        <span className="sr-only group-data-[state=checked]:hidden">Off</span>
        <span className="sr-only hidden group-data-[state=checked]:inline">On</span>
      </SwitchPrimitive.Root>
    </div>
  );
}
