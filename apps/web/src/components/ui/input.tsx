import type { InputHTMLAttributes, ReactNode, Ref, TextareaHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export const fieldControlClass = cn(
  'w-full rounded-md border-[1.5px] border-border bg-inset px-3 text-md text-text outline-none',
  'focus:border-accent-fg aria-invalid:border-danger',
  'disabled:cursor-not-allowed disabled:text-muted',
);

export function Input({
  className,
  ref,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { ref?: Ref<HTMLInputElement> | undefined }): ReactNode {
  return (
    <input ref={ref} className={cn(fieldControlClass, 'h-11 md:h-10', className)} {...props} />
  );
}

export function Textarea({
  className,
  ref,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & {
  ref?: Ref<HTMLTextAreaElement> | undefined;
}): ReactNode {
  return (
    <textarea
      ref={ref}
      className={cn(fieldControlClass, 'min-h-24 resize-y py-2 leading-5', className)}
      {...props}
    />
  );
}
