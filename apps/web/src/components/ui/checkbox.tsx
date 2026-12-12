import type { InputHTMLAttributes, ReactNode, Ref } from 'react';
import { cn } from '@/lib/cn';

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: ReactNode;
  description?: ReactNode;
  ref?: Ref<HTMLInputElement> | undefined;
}

/** Native checkbox with a clickable label (keyboard: Space toggles). */
export function Checkbox({
  label,
  description,
  className,
  ref,
  ...props
}: CheckboxProps): ReactNode {
  return (
    <label
      className={cn(
        'flex cursor-pointer items-start gap-2.5',
        props.disabled && 'cursor-not-allowed text-muted',
        className,
      )}
    >
      <input
        ref={ref}
        type="checkbox"
        className="mt-px size-4.5 shrink-0 accent-primary"
        {...props}
      />
      <span className="flex flex-col gap-0.5">
        <span>{label}</span>
        {description ? <span className="text-sm text-muted">{description}</span> : null}
      </span>
    </label>
  );
}
