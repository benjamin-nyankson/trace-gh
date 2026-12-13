import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';

export function Card({ className, ...props }: HTMLAttributes<HTMLElement>): ReactNode {
  return (
    <section
      className={cn('rounded-lg border border-border bg-surface px-4 pt-3.5 pb-4', className)}
      {...props}
    />
  );
}

export function CardHeader({
  title,
  description,
  actions,
  className,
  headingLevel = 2,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
  headingLevel?: 2 | 3;
}): ReactNode {
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  return (
    // Wraps: when title and actions don't both fit, the actions move under the title.
    <header className={cn('mb-3 flex flex-wrap items-start gap-x-3 gap-y-2', className)}>
      <div className="min-w-[12rem] flex-1">
        <Heading className="text-md font-semibold">{title}</Heading>
        {description ? <p className="text-sm text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </header>
  );
}

/** Recessed box inside a card (stat boxes, key-value groups). */
export function Inset({ className, ...props }: HTMLAttributes<HTMLDivElement>): ReactNode {
  return (
    <div className={cn('rounded-md border border-border bg-inset p-3', className)} {...props} />
  );
}

/** Key-value list used in detail panels. */
export function KeyValueList({
  items,
  className,
}: {
  items: readonly { key: string; label: ReactNode; value: ReactNode }[];
  className?: string;
}): ReactNode {
  return (
    <dl className={cn('grid grid-cols-[minmax(0,auto)_minmax(0,1fr)] gap-x-4 gap-y-2', className)}>
      {items.map((it) => (
        <div key={it.key} className="contents">
          <dt className="text-muted">{it.label}</dt>
          <dd className="text-right font-medium [overflow-wrap:anywhere]">{it.value}</dd>
        </div>
      ))}
    </dl>
  );
}
