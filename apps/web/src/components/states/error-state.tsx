'use client';

import { CircleAlert, RotateCw, ShieldX, WifiOff } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Banner } from '@/components/ui/banner';
import { ApiRequestError } from '@/lib/api/client';

/** Request reference shown with every error so it can be matched to server logs (no personal data). */
export function RequestRef({ error }: { error: unknown }): ReactNode {
  if (!(error instanceof ApiRequestError) || (!error.requestId && error.code === 'UNKNOWN')) {
    return null;
  }
  return (
    <span className="text-xs text-muted">
      {error.code !== 'UNKNOWN' && error.code !== 'NETWORK_ERROR' ? (
        <>
          Error code <code className="font-mono">{error.code}</code>
          {error.requestId ? ' · ' : ''}
        </>
      ) : null}
      {error.requestId ? (
        <>
          Request <code className="font-mono">{error.requestId}</code>
        </>
      ) : null}
    </span>
  );
}

/** Human message for an API error; falls back to a generic sentence for server faults. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.isNetwork) return "Couldn't reach TraceGH. Check your connection and try again.";
    if (error.status >= 500)
      return 'The server had a problem. Nothing was saved. Try again in a moment.';
    if (error.code === 'RATE_LIMITED') return 'Too many requests. Wait a minute and try again.';
    return error.message;
  }
  return 'Something went wrong. Try again.';
}

/** Inline panel error with Retry (screen 23, API error inside a panel). */
export function PanelError({
  error,
  onRetry,
  title = "Couldn't load this.",
  className,
}: {
  error: unknown;
  onRetry?: () => void;
  title?: string;
  className?: string;
}): ReactNode {
  return (
    <Banner
      tone="error"
      title={title}
      {...(className ? { className } : {})}
      action={
        onRetry ? (
          <Button size="sm" onClick={onRetry}>
            <RotateCw aria-hidden="true" />
            Try again
          </Button>
        ) : undefined
      }
    >
      <p>{errorMessage(error)}</p>
      <RequestRef error={error} />
    </Banner>
  );
}

/** Full-page API error (screen 23 "Something went wrong"). */
export function PageError({ error, onRetry }: { error: unknown; onRetry?: () => void }): ReactNode {
  const offline = error instanceof ApiRequestError && error.isNetwork;
  return (
    <div className="rounded-lg border border-border bg-surface">
      <EmptyState
        icon={offline ? WifiOff : CircleAlert}
        title={offline ? "You're offline" : 'TraceGH couldn’t complete that request'}
        actions={
          <>
            {onRetry ? (
              <Button variant="primary" onClick={onRetry}>
                <RotateCw aria-hidden="true" />
                Try again
              </Button>
            ) : null}
            <Link href="/overview" className={buttonVariants()}>
              Go to Overview
            </Link>
          </>
        }
      >
        <p>{errorMessage(error)}</p>
        <p className="mt-2">
          <RequestRef error={error} />
        </p>
        <p className="mt-2 text-xs">
          If it keeps happening, share the request ID with the person who runs this demo. It
          contains no personal data.
        </p>
      </EmptyState>
    </div>
  );
}

/** 403 (screen 23): nothing on the page was loaded. */
export function Forbidden({
  error,
  message = "This page needs a role your account doesn't have. Nothing on it was loaded. If you think you should have access, ask the person who runs this TraceGH demo.",
  action,
}: {
  error?: unknown;
  message?: string;
  action?: ReactNode;
}): ReactNode {
  return (
    <div className="rounded-lg border border-border bg-surface" data-testid="forbidden">
      <EmptyState
        icon={ShieldX}
        title="You don't have access to this page"
        actions={
          action ?? (
            <Link href="/overview" className={buttonVariants({ variant: 'primary' })}>
              Go to Overview
            </Link>
          )
        }
      >
        <p className="text-xs font-semibold tracking-[0.06em] uppercase">Error 403</p>
        <p className="mt-1">{message}</p>
        {error ? (
          <p className="mt-2">
            <RequestRef error={error} />
          </p>
        ) : null}
      </EmptyState>
    </div>
  );
}

/** True when a query failed because the caller's role or ownership doesn't allow it. */
export function isForbidden(error: unknown): boolean {
  return error instanceof ApiRequestError && error.status === 403;
}

export function isNotFound(error: unknown): boolean {
  return error instanceof ApiRequestError && error.status === 404;
}
