'use client';

import type { SharingSessionDto } from '@tracegh/types';
import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { formatTime, scopeLabel, timeLeft } from '@/lib/format';

export type LiveState = 'live' | 'waiting' | 'stale' | 'paused' | 'pending' | 'ended';

const STATE: Record<LiveState, { label: string; tone: 'ok' | 'warn' | 'neutral' | 'info' }> = {
  live: { label: 'Live', tone: 'ok' },
  waiting: { label: 'Waiting', tone: 'info' },
  stale: { label: 'Stale', tone: 'warn' },
  paused: { label: 'Paused', tone: 'warn' },
  pending: { label: 'Pending', tone: 'info' },
  ended: { label: 'Ended', tone: 'neutral' },
};

export function otherName(s: SharingSessionDto): string {
  const p = s.role === 'OWNER' ? s.viewer : s.owner;
  return p.displayName ?? p.email;
}

function initials(name: string): string {
  return name
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');
}

/** One sharing session: who, which device, scope, time left, and the stop action for this side. */
export function SessionRow({
  session: s,
  state,
  now,
  selected,
  onSelect,
  onStop,
  stopping,
}: {
  session: SharingSessionDto;
  state: LiveState;
  now: number;
  selected?: boolean;
  onSelect?: () => void;
  onStop?: () => void;
  stopping?: boolean;
}): ReactNode {
  const name = otherName(s);
  const open = s.status === 'ACTIVE' || s.status === 'PENDING';
  return (
    <li
      className={cn(
        'grid grid-cols-[36px_minmax(0,1fr)] gap-3 rounded-md border border-border bg-inset p-3',
        selected && 'border-accent-fg',
      )}
    >
      <span
        aria-hidden="true"
        className="grid size-9 place-items-center rounded-full bg-surface text-sm font-semibold"
      >
        {initials(name)}
      </span>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-1.5">
          {onSelect ? (
            <button
              type="button"
              className="text-left font-semibold"
              aria-pressed={selected}
              onClick={onSelect}
            >
              {s.role === 'OWNER' ? `You → ${name}` : `${name} → you`}
            </button>
          ) : (
            <b className="font-semibold">
              {s.role === 'OWNER' ? `You → ${name}` : `${name} → you`}
            </b>
          )}
          <Badge tone={STATE[state].tone}>
            {s.role === 'OWNER' && state === 'live' ? 'Sharing' : STATE[state].label}
          </Badge>
        </div>
        <p className="text-sm text-muted">
          {s.device.label} · {scopeLabel(s.historyEnabled)}
        </p>
        <p className="text-sm text-muted">
          {open ? (
            <>
              <b className="text-text">{timeLeft(s.expiresAt, now)}</b> · ends{' '}
              {formatTime(s.expiresAt)}
            </>
          ) : s.endedAt ? (
            `Ended at ${formatTime(s.endedAt)}`
          ) : (
            'Ended'
          )}
        </p>
        {open && onStop ? (
          <Button
            size="sm"
            variant="danger-outline"
            className="mt-2"
            disabled={stopping}
            onClick={onStop}
          >
            {s.role === 'OWNER'
              ? 'Stop sharing'
              : s.status === 'PENDING'
                ? 'Decline'
                : 'Stop viewing'}
          </Button>
        ) : null}
      </div>
    </li>
  );
}
