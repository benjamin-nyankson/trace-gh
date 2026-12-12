import { cva, type VariantProps } from 'class-variance-authority';
import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** Status badges always pair colour with text (and usually an icon). */
export const badgeVariants = cva(
  'inline-flex h-5.5 items-center gap-1.5 whitespace-nowrap rounded-full border px-2 text-xs font-semibold [&_svg]:size-3.5 [&_svg]:shrink-0',
  {
    variants: {
      tone: {
        neutral: 'border-border bg-inset text-muted',
        ok: 'border-primary-fg/45 bg-primary/18 text-primary-fg',
        // Lighter tint in the light theme keeps amber text at 4.5:1 or more.
        warn: 'border-warning/45 bg-warning/12 text-warning [[data-theme=light]_&]:bg-warning/5',
        info: 'border-accent-fg/45 bg-accent/14 text-accent-fg',
        error: 'border-danger/45 bg-danger/10 text-danger',
        synthetic: 'border-sim/50 bg-sim-fill/15 text-sim',
      },
    },
    defaultVariants: { tone: 'neutral' },
  },
);

export type BadgeProps = HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>;

export function Badge({ className, tone, ...props }: BadgeProps): ReactNode {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}

/** Marks synthetic or demo figures (DESIGN.md: demo metrics must be labelled). */
export function DemoTag({ className }: { className?: string }): ReactNode {
  return (
    <span
      className={cn(
        'inline-flex h-4.5 items-center rounded-sm border border-border bg-inset px-1.5 text-2xs font-semibold tracking-[0.06em] text-muted uppercase',
        className,
      )}
    >
      Demo
    </span>
  );
}
