'use client';

import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import type { AuditEventDto, AuditPageMeta } from '@tracegh/types';
import { Copy, ScrollText, X } from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Forbidden, PanelError, isForbidden } from '@/components/states/error-state';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { TBody, THead, Table, Td, Th, Tr } from '@/components/ui/table';
import { api, apiData } from '@/lib/api/client';
import { keys } from '@/lib/api/keys';
import { useProfile } from '@/lib/auth/signed-in';
import { formatDateTime } from '@/lib/format';

const OUTCOME: Record<AuditEventDto['outcome'], { label: string; tone: 'ok' | 'error' | 'warn' }> =
  {
    SUCCESS: { label: 'Success', tone: 'ok' },
    FAILURE: { label: 'Failure', tone: 'error' },
    DENIED: { label: 'Denied', tone: 'warn' },
  };

/** "AUTH_LOGIN" → "Auth login": a readable label beside the code the API sends. */
function actionLabel(code: string): string {
  const words = code.toLowerCase().split('_');
  const text = words.join(' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function actor(e: AuditEventDto): string {
  return e.actorRef
    ? `${e.actorRef}${e.actorRole ? ` · ${e.actorRole.toLowerCase()}` : ''}`
    : 'No account';
}

interface Filters {
  action: string;
  outcome: string;
  from: string;
  to: string;
}
const NONE: Filters = { action: '', outcome: '', from: '', to: '' };

/** Approved screen 22. Admins only; no locations, numbers, names, tokens or IPs are ever recorded. */
export function AuditLogsScreen(): ReactNode {
  const profile = useProfile();
  const allowed = profile.role === 'ADMIN';
  const [draft, setDraft] = useState<Filters>(NONE);
  const [filters, setFilters] = useState<Filters>(NONE);
  const [open, setOpen] = useState<AuditEventDto | null>(null);
  const [copied, setCopied] = useState(false);
  const query: Record<string, string> = Object.fromEntries(
    Object.entries({
      action: filters.action,
      outcome: filters.outcome,
      from: filters.from ? new Date(`${filters.from}T00:00:00Z`).toISOString() : '',
      to: filters.to ? new Date(`${filters.to}T23:59:59.999Z`).toISOString() : '',
    }).filter(([, v]) => v !== ''),
  );
  const actions = useQuery({
    queryKey: keys.auditActions(),
    queryFn: ({ signal }) => apiData<string[]>('/admin/audit/actions', { signal }),
    enabled: allowed,
  });
  const events = useInfiniteQuery({
    queryKey: keys.audit(query),
    queryFn: ({ pageParam, signal }) =>
      api<AuditEventDto[], AuditPageMeta>('/admin/audit', {
        query: { limit: 50, cursor: pageParam, ...query },
        signal,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.meta?.nextCursor ?? undefined,
    enabled: allowed,
  });
  const header = (
    <PageHeader
      title="Audit logs"
      description="Who did what, and when. Kept 12 months, can't be edited or exported."
    />
  );
  if (!allowed || (events.isError && isForbidden(events.error))) {
    return (
      <div className="grid gap-4">
        {header}
        <Forbidden
          error={events.error ?? undefined}
          message="Audit logs are only for administrators. Refused requests are logged."
          action={
            profile.role === 'MODERATOR' ? (
              <Link href="/admin/moderation" className={buttonVariants({ variant: 'primary' })}>
                Go to Moderation
              </Link>
            ) : undefined
          }
        />
      </div>
    );
  }
  const items = events.data?.pages.flatMap((p) => p.data) ?? [];
  const chips = (Object.keys(filters) as (keyof Filters)[]).filter((k) => filters[k] !== '');
  const chipText = (k: keyof Filters): string =>
    k === 'action'
      ? actionLabel(filters.action)
      : k === 'outcome'
        ? OUTCOME[filters.outcome as AuditEventDto['outcome']].label
        : `${k === 'from' ? 'From' : 'To'} ${filters[k]}`;
  const removeChip = (k: keyof Filters): void => {
    const next = { ...filters, [k]: '' };
    setFilters(next);
    setDraft(next);
  };

  return (
    <div className="grid gap-4">
      {header}
      <Card>
        <form
          className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]"
          onSubmit={(e) => {
            e.preventDefault();
            setFilters(draft);
          }}
        >
          <Field label="Action">
            <Select
              value={draft.action}
              onChange={(e) => {
                setDraft({ ...draft, action: e.target.value });
              }}
            >
              <option value="">All actions</option>
              {(actions.data ?? []).map((a) => (
                <option key={a} value={a}>
                  {actionLabel(a)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Outcome">
            <Select
              value={draft.outcome}
              onChange={(e) => {
                setDraft({ ...draft, outcome: e.target.value });
              }}
            >
              <option value="">All outcomes</option>
              <option value="SUCCESS">Success</option>
              <option value="FAILURE">Failure</option>
              <option value="DENIED">Denied</option>
            </Select>
          </Field>
          <Field label="From">
            <Input
              type="date"
              value={draft.from}
              onChange={(e) => {
                setDraft({ ...draft, from: e.target.value });
              }}
            />
          </Field>
          <Field label="To">
            <Input
              type="date"
              value={draft.to}
              onChange={(e) => {
                setDraft({ ...draft, to: e.target.value });
              }}
            />
          </Field>
          <Button type="submit" variant="primary">
            Apply
          </Button>
        </form>
        {chips.length > 0 ? (
          <div className="mt-3 flex flex-wrap items-center gap-2" aria-label="Active filters">
            {chips.map((k) => (
              <Button
                key={k}
                size="sm"
                className="rounded-full"
                aria-label={`Remove filter ${chipText(k)}`}
                onClick={() => {
                  removeChip(k);
                }}
              >
                {chipText(k)} <X aria-hidden="true" />
              </Button>
            ))}
            <Button
              size="sm"
              variant="link"
              onClick={() => {
                setFilters(NONE);
                setDraft(NONE);
              }}
            >
              Clear all
            </Button>
          </div>
        ) : null}
      </Card>
      <Card>
        <CardHeader title="Events" description="Newest first · times in GMT (Africa/Accra)" />
        {events.isPending ? (
          <div className="grid gap-2" aria-busy="true" aria-label="Loading events">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-10" />
            ))}
          </div>
        ) : events.isError ? (
          <PanelError
            error={events.error}
            title="Couldn't load the audit log."
            onRetry={() => void events.refetch()}
          />
        ) : items.length === 0 ? (
          chips.length > 0 ? (
            <EmptyState
              icon={ScrollText}
              title="No events match these filters"
              actions={
                <Button
                  onClick={() => {
                    setFilters(NONE);
                    setDraft(NONE);
                  }}
                >
                  Clear filters
                </Button>
              }
            />
          ) : (
            <EmptyState icon={ScrollText} title="No events yet" />
          )
        ) : (
          <>
            <div className="max-md:hidden">
              <Table caption="Audit events, newest first">
                <THead>
                  <Tr>
                    <Th>Time</Th>
                    <Th>Actor</Th>
                    <Th>Action</Th>
                    <Th>Resource</Th>
                    <Th>Outcome</Th>
                    <Th>Request</Th>
                  </Tr>
                </THead>
                <TBody>
                  {items.map((e) => (
                    <Tr key={e.id}>
                      <Td className="whitespace-nowrap tabular-nums">
                        <button
                          type="button"
                          className="text-left underline-offset-2 hover:underline"
                          onClick={() => {
                            setOpen(e);
                          }}
                        >
                          {formatDateTime(e.createdAt)}
                        </button>
                      </Td>
                      <Td className="whitespace-nowrap">{actor(e)}</Td>
                      <Td>
                        <span className="block">{actionLabel(e.action)}</span>
                        <code className="text-xs text-muted">{e.action}</code>
                      </Td>
                      <Td className="text-sm">
                        {e.resourceType}
                        {e.resourceId ? (
                          <span className="block font-mono text-xs text-muted">
                            {e.resourceId.slice(0, 12)}
                          </span>
                        ) : null}
                      </Td>
                      <Td>
                        <Badge tone={OUTCOME[e.outcome].tone}>{OUTCOME[e.outcome].label}</Badge>
                      </Td>
                      <Td className="font-mono text-xs text-muted">{e.requestId.slice(0, 8)}</Td>
                    </Tr>
                  ))}
                </TBody>
              </Table>
            </div>
            <ul className="grid gap-2 md:hidden">
              {items.map((e) => (
                <li key={e.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(e);
                    }}
                    className="grid w-full grid-cols-[minmax(0,1fr)_auto] gap-1 rounded-md border border-border bg-inset p-3 text-left"
                  >
                    <b>{actionLabel(e.action)}</b>
                    <Badge tone={OUTCOME[e.outcome].tone}>{OUTCOME[e.outcome].label}</Badge>
                    <span className="text-sm text-muted">{actor(e)}</span>
                    <span className="text-sm text-muted tabular-nums">
                      {formatDateTime(e.createdAt)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {events.hasNextPage ? (
              <Button
                size="sm"
                className="mt-3"
                disabled={events.isFetchingNextPage}
                onClick={() => void events.fetchNextPage()}
              >
                {events.isFetchingNextPage ? 'Loading…' : 'Load older'}
              </Button>
            ) : (
              <p className="mt-3 text-sm text-muted">End of results</p>
            )}
            <p className="mt-2 text-xs text-muted">
              Never recorded here: locations, phone numbers, names or emails, passwords, tokens, IP
              addresses or report text.
            </p>
          </>
        )}
      </Card>
      {open ? (
        <Dialog
          open
          onOpenChange={(o) => {
            if (!o) {
              setOpen(null);
              setCopied(false);
            }
          }}
        >
          <DialogContent
            title={actionLabel(open.action)}
            description={open.action}
            footer={
              <DialogClose asChild>
                <Button>Close</Button>
              </DialogClose>
            }
          >
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-sm">
              <dt className="text-muted">Time</dt>
              <dd>{new Date(open.createdAt).toISOString()}</dd>
              <dt className="text-muted">Actor</dt>
              <dd>{actor(open)}</dd>
              <dt className="text-muted">Resource</dt>
              <dd className="break-all">
                {open.resourceType}
                {open.resourceId ? ` · ${open.resourceId}` : ''}
              </dd>
              <dt className="text-muted">Outcome</dt>
              <dd>
                <Badge tone={OUTCOME[open.outcome].tone}>{OUTCOME[open.outcome].label}</Badge>
              </dd>
              <dt className="text-muted">Request ID</dt>
              <dd className="flex flex-wrap items-center gap-2 break-all font-mono text-xs">
                {open.requestId}
                <Button
                  size="sm"
                  onClick={() => {
                    void navigator.clipboard.writeText(open.requestId).then(() => {
                      setCopied(true);
                    });
                  }}
                >
                  <Copy aria-hidden="true" />
                  {copied ? 'Copied' : 'Copy'}
                </Button>
              </dd>
            </dl>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}
