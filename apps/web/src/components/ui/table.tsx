import type { HTMLAttributes, ReactNode, TdHTMLAttributes, ThHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

/**
 * Dense data table. The wrapper scrolls horizontally instead of overflowing the page;
 * screens that need a card layout on mobile render one separately.
 */
export function Table({
  className,
  caption,
  children,
  ...props
}: HTMLAttributes<HTMLTableElement> & {
  /** Required: names the table and its scroll region for screen readers. */
  caption: string;
}): ReactNode {
  return (
    // Focusable so keyboard users can scroll a wide table (WCAG 2.1.1).
    <div
      role="region"
      aria-label={caption}
      tabIndex={0}
      className="w-full overflow-x-auto rounded-sm"
    >
      <table className={cn('w-full border-collapse text-left text-base', className)} {...props}>
        <caption className="sr-only">{caption}</caption>
        {children}
      </table>
    </div>
  );
}

export function THead(props: HTMLAttributes<HTMLTableSectionElement>): ReactNode {
  return <thead {...props} />;
}
export function TBody(props: HTMLAttributes<HTMLTableSectionElement>): ReactNode {
  return <tbody {...props} />;
}

export function Tr({ className, ...props }: HTMLAttributes<HTMLTableRowElement>): ReactNode {
  return (
    <tr
      className={cn(
        'border-b border-border last:border-b-0 aria-selected:bg-accent/10 [tbody_&]:hover:bg-text/4',
        className,
      )}
      {...props}
    />
  );
}

export function Th({
  className,
  scope,
  ...props
}: ThHTMLAttributes<HTMLTableCellElement>): ReactNode {
  return (
    <th
      scope={scope ?? 'col'}
      className={cn('h-9 px-3 text-sm font-semibold whitespace-nowrap text-muted', className)}
      {...props}
    />
  );
}

export function Td({ className, ...props }: TdHTMLAttributes<HTMLTableCellElement>): ReactNode {
  return <td className={cn('h-11 px-3 align-middle', className)} {...props} />;
}
