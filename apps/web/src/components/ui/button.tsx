import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react';
import { cn } from '@/lib/cn';

/** Heights follow the design: 40px desktop, 44px touch targets below 768px. */
export const buttonVariants = cva(
  [
    'inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md border',
    'font-semibold no-underline transition-[filter,border-color,background-color]',
    'active:translate-y-px disabled:pointer-events-none aria-disabled:pointer-events-none',
    'disabled:border-border disabled:bg-inset disabled:text-muted',
    'aria-disabled:border-border aria-disabled:bg-inset aria-disabled:text-muted',
    '[&_svg]:size-4 [&_svg]:shrink-0',
  ],
  {
    variants: {
      variant: {
        default: 'border-border bg-surface text-text hover:border-border-strong',
        primary: 'border-primary bg-primary text-white hover:brightness-90',
        danger: 'border-danger-fill bg-danger-fill text-white hover:brightness-90',
        'danger-outline': 'border-danger bg-transparent text-danger hover:bg-danger/8',
        ghost: 'border-transparent bg-transparent text-text hover:bg-text/7',
        link: 'h-auto border-transparent bg-transparent p-0 text-accent-fg underline-offset-2 hover:underline',
      },
      size: {
        md: 'h-11 px-4 text-base md:h-10',
        sm: 'h-8 px-2.5 text-sm',
        icon: 'size-11 p-0 md:size-10',
        'icon-sm': 'size-8 p-0',
      },
      block: { true: 'w-full' },
    },
    compoundVariants: [{ variant: 'link', className: 'h-auto px-0' }],
    defaultVariants: { variant: 'default', size: 'md' },
  },
);

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants> & {
    /** Render the child element (for example a link) with button styling. */
    asChild?: boolean;
    ref?: Ref<HTMLButtonElement> | undefined;
  };

export function Button({
  className,
  variant,
  size,
  block,
  asChild = false,
  type,
  ...props
}: ButtonProps): ReactNode {
  const classes = cn(buttonVariants({ variant, size, block }), className);
  if (asChild) return <Slot.Root className={classes} {...props} />;
  return <button type={type ?? 'button'} className={classes} {...props} />;
}
