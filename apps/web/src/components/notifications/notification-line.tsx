'use client';

import type { NotificationDto } from '@tracegh/types';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { formatShort, formatTime } from '@/lib/format';
import { notificationContent } from './notification-content';

const TONE = {
  ok: 'text-primary-fg',
  info: 'text-accent-fg',
  warn: 'text-warning',
  muted: 'text-muted',
} as const;

/** One notification. `compact`: the Overview's Recent alerts list. */
export function NotificationLine({
  notification,
  compact = false,
  onOpen,
}: {
  notification: NotificationDto;
  compact?: boolean;
  /** Marks it read when its action is followed. */
  onOpen?: (id: string) => void;
}): ReactNode {
  const c = notificationContent(notification);
  const Icon = c.icon;
  const unread = notification.readAt === null;
  if (compact) {
    return (
      <li className="flex items-start gap-2.5 py-1.5">
        <span
          className={cn(
            'grid size-7 shrink-0 place-items-center rounded-md bg-inset',
            TONE[c.tone],
          )}
        >
          <Icon aria-hidden="true" className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <b className={cn('block truncate', unread ? 'font-semibold' : 'font-medium')}>
            {unread ? <span className="sr-only">Unread: </span> : null}
            {c.title}
          </b>
          <span className="block truncate text-sm text-muted">{c.detail}</span>
        </span>
        <time className="shrink-0 text-xs text-muted">{formatShort(notification.createdAt)}</time>
      </li>
    );
  }
  return (
    <li
      className={cn(
        'relative grid grid-cols-[32px_minmax(0,1fr)] items-start gap-3 rounded-lg border border-border bg-inset p-3 md:grid-cols-[36px_minmax(0,1fr)_auto]',
        unread &&
          'border-[color-mix(in_oklab,var(--accent-fg)_35%,var(--border))] bg-[color-mix(in_oklab,var(--accent)_8%,var(--surface))]',
      )}
    >
      <span
        className={cn(
          'grid size-8 place-items-center rounded-[10px] border border-border bg-surface md:size-9',
          TONE[c.tone],
        )}
      >
        <Icon aria-hidden="true" className="size-4.5" />
      </span>
      <div className="grid min-w-0 gap-1">
        <p className="font-semibold">
          {unread ? <span className="sr-only">Unread: </span> : null}
          {c.title}
        </p>
        <p className="text-sm text-muted">{c.detail}</p>
        {c.action ? (
          <div className="mt-1">
            <Link
              href={c.action.href}
              className={buttonVariants({ size: 'sm' })}
              onClick={() => onOpen?.(notification.id)}
            >
              {c.action.label}
            </Link>
          </div>
        ) : null}
      </div>
      <time
        dateTime={notification.createdAt}
        className="col-start-2 text-sm whitespace-nowrap text-muted tabular-nums md:col-start-3 md:pr-4"
      >
        {formatTime(notification.createdAt)}
      </time>
      {unread ? (
        <span
          aria-hidden="true"
          className="absolute top-4 right-3 size-2 rounded-full bg-accent-fg"
        />
      ) : null}
    </li>
  );
}
