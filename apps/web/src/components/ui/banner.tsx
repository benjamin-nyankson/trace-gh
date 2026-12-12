import { cva, type VariantProps } from 'class-variance-authority';
import { CircleAlert, CircleCheck, Info, TriangleAlert, type LucideIcon } from 'lucide-react';
import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';

const bannerVariants = cva('flex items-start gap-2.5 rounded-lg border px-3 py-2.5', {
  variants: {
    tone: {
      neutral: 'border-border bg-inset',
      info: 'border-accent-fg/45 bg-[color-mix(in_oklab,var(--accent)_12%,var(--surface))]',
      ok: 'border-primary-fg/45 bg-[color-mix(in_oklab,var(--primary)_16%,var(--surface))]',
      warn: 'border-warning/50 bg-[color-mix(in_oklab,var(--warning)_12%,var(--surface))]',
      error: 'border-danger/50 bg-[color-mix(in_oklab,var(--danger)_10%,var(--surface))]',
    },
  },
  defaultVariants: { tone: 'neutral' },
});

const ICONS: Record<NonNullable<VariantProps<typeof bannerVariants>['tone']>, LucideIcon> = {
  neutral: Info,
  info: Info,
  ok: CircleCheck,
  warn: TriangleAlert,
  error: CircleAlert,
};
const ICON_COLOUR = {
  neutral: 'text-muted',
  info: 'text-accent-fg',
  ok: 'text-primary-fg',
  warn: 'text-warning',
  error: 'text-danger',
} as const;

export type BannerProps = Omit<HTMLAttributes<HTMLDivElement>, 'title'> &
  VariantProps<typeof bannerVariants> & {
    title?: ReactNode;
    icon?: LucideIcon;
    /** Right-aligned action, for example a Retry button. */
    action?: ReactNode;
  };

/**
 * Inline notice. Errors and warnings are announced (role="alert"/"status");
 * the icon and wording carry the meaning, not the colour alone.
 */
export function Banner({
  className,
  tone,
  title,
  icon,
  action,
  children,
  role,
  ...props
}: BannerProps): ReactNode {
  const t = tone ?? 'neutral';
  const Icon = icon ?? ICONS[t];
  return (
    <div
      role={role ?? (t === 'error' ? 'alert' : t === 'warn' ? 'status' : undefined)}
      className={cn(bannerVariants({ tone: t }), className)}
      {...props}
    >
      <Icon aria-hidden="true" className={cn('mt-px size-4 shrink-0', ICON_COLOUR[t])} />
      <div className="min-w-0 flex-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div className={cn(title ? 'text-muted' : undefined)}>{children}</div> : null}
      </div>
      {action ? <div className="ml-auto shrink-0">{action}</div> : null}
    </div>
  );
}
