'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { LookupHistoryItemDto } from '@tracegh/types';
import { History, Search, ShieldAlert, Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { SignalBadge } from '@/components/fraud/signal-badge';
import { PanelError } from '@/components/states/error-state';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { api, apiData } from '@/lib/api/client';
import { keys } from '@/lib/api/keys';
import { formatShort } from '@/lib/format';
import { useNow } from '@/lib/use-now';
import { useOnline } from '@/lib/use-online';

const KEEP_DAYS = 7;

function deletesIn(createdAt: string, now: number): string {
  const days = Math.max(
    0,
    Math.ceil((new Date(createdAt).getTime() + KEEP_DAYS * 86_400_000 - now) / 86_400_000),
  );
  return days <= 1 ? 'Deletes within a day' : `Deletes in ${String(days)} d`;
}

/** Saved lookups and scam checks (masked numbers, opt-in, 7 days). */
export function LookupHistoryCard({ limit = 5 }: { limit?: number }): ReactNode {
  const online = useOnline();
  const queryClient = useQueryClient();
  const [showAll, setShowAll] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const history = useQuery({
    queryKey: keys.lookups(),
    queryFn: ({ signal }) =>
      apiData<LookupHistoryItemDto[]>('/lookups', { query: { limit: 50 }, signal }),
    enabled: online,
  });
  const clear = useMutation({
    mutationFn: () => api('/lookups', { method: 'DELETE' }),
    onSuccess: () => {
      setConfirm(false);
      void queryClient.invalidateQueries({ queryKey: keys.lookups() });
      void queryClient.invalidateQueries({ queryKey: keys.dashboard() });
    },
  });
  const items = history.data ?? [];
  const shown = showAll ? items : items.slice(0, limit);
  const now = useNow(60_000);
  return (
    <Card>
      <CardHeader
        title="Lookup history"
        description="Masked numbers · kept 7 days · opt-in"
        actions={
          items.length > limit ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setShowAll((v) => !v);
              }}
            >
              {showAll ? 'Show fewer' : `View all ${String(items.length)}`}
            </Button>
          ) : null
        }
      />
      {!online ? (
        <p className="text-sm text-muted">Your saved history is hidden until you reconnect.</p>
      ) : history.isPending ? (
        <div className="grid gap-2" aria-busy="true" aria-label="Loading history">
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
        </div>
      ) : history.isError ? (
        <PanelError
          error={history.error}
          title="Couldn't load your history."
          onRetry={() => void history.refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyState icon={History} title="No saved lookups" className="py-4">
          Lookups are only saved if you tick “Save to my history”.
        </EmptyState>
      ) : (
        <>
          <ul className="grid gap-1">
            {shown.map((h) => {
              const Icon = h.kind === 'LOOKUP' ? Search : ShieldAlert;
              return (
                <li
                  key={h.id}
                  className="grid grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-2 rounded-md px-1 py-1.5"
                >
                  <span className="grid size-7 place-items-center rounded-md bg-inset text-muted">
                    <Icon aria-hidden="true" className="size-3.5" />
                    <span className="sr-only">{h.kind === 'LOOKUP' ? 'Lookup' : 'Scam check'}</span>
                  </span>
                  <span className="min-w-0">
                    <b className="block font-semibold tabular-nums">{h.maskedNumber}</b>
                    <span className="block truncate text-xs text-muted">
                      {h.originalProvider ?? 'No original allocation'} ·{' '}
                      {deletesIn(h.createdAt, now)}
                    </span>
                  </span>
                  <span className="grid justify-items-end gap-1">
                    <time className="text-xs text-muted" dateTime={h.createdAt}>
                      {formatShort(h.createdAt)}
                    </time>
                    {h.reportLabel ? <SignalBadge label={h.reportLabel} /> : null}
                  </span>
                </li>
              );
            })}
          </ul>
          <Button
            size="sm"
            variant="danger-outline"
            className="mt-3"
            onClick={() => {
              setConfirm(true);
            }}
          >
            <Trash2 aria-hidden="true" /> Clear history
          </Button>
        </>
      )}
      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent
          title="Clear lookup history?"
          description="This deletes every saved lookup and scam check now. It can't be undone. Lookups you make later are only saved if you tick “Save to my history”."
          footer={
            <>
              <DialogClose asChild>
                <Button>Cancel</Button>
              </DialogClose>
              <Button
                variant="danger"
                disabled={clear.isPending}
                onClick={() => {
                  clear.mutate();
                }}
              >
                Clear history
              </Button>
            </>
          }
        >
          {clear.isError ? (
            <PanelError error={clear.error} title="Couldn't clear your history." />
          ) : null}
        </DialogContent>
      </Dialog>
    </Card>
  );
}
