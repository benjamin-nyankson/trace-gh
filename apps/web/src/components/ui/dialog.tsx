'use client';

import { Dialog as DialogPrimitive } from 'radix-ui';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * Modal dialog (Radix): focus is trapped inside, Escape closes, focus returns to the trigger.
 * Footer buttons stretch to full width on mobile.
 */
export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

export function DialogContent({
  title,
  description,
  icon,
  children,
  footer,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  className?: string;
}): ReactNode {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-60 bg-scrim" />
      <div className="pointer-events-none fixed inset-0 z-60 grid place-items-center p-4">
        <DialogPrimitive.Content
          className={cn(
            'pointer-events-auto grid w-full max-w-[440px] gap-3 rounded-xl border border-border bg-surface p-5 shadow-[0_16px_48px_rgb(0_0_0/0.4)]',
            className,
          )}
          {...(description ? {} : { 'aria-describedby': undefined })}
        >
          <DialogPrimitive.Title className="flex items-center gap-2 text-lg font-semibold">
            {icon}
            {title}
          </DialogPrimitive.Title>
          {description ? (
            <DialogPrimitive.Description className="text-muted">
              {description}
            </DialogPrimitive.Description>
          ) : null}
          {children}
          {footer ? (
            <div className="flex flex-wrap justify-end gap-2 max-md:[&>*]:flex-1">{footer}</div>
          ) : null}
        </DialogPrimitive.Content>
      </div>
    </DialogPrimitive.Portal>
  );
}
