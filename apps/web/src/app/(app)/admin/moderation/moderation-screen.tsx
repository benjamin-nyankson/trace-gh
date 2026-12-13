'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { GHANA_REGIONS, REPORT_LIMITS } from '@tracegh/constants';
import type {
  CursorPageMeta,
  ModerationDisputeDto,
  ModerationDisputeItemDto,
  ModerationQueueItemDto,
  ModerationReportDto,
  ModerationSummaryDto,
} from '@tracegh/types';
import { CircleCheck, Inbox } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { SignalBadge } from '@/components/fraud/signal-badge';
import { PageHeader } from '@/components/shell/page-header';
import { Forbidden, PanelError, isForbidden } from '@/components/states/error-state';
import { Badge } from '@/components/ui/badge';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, Inset } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { Textarea } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { Skeleton } from '@/components/ui/skeleton';
import { api, apiData } from '@/lib/api/client';
import { keys } from '@/lib/api/keys';
import { useProfile } from '@/lib/auth/signed-in';
import { cn } from '@/lib/cn';
import { categoryLabel, formatDate, formatDateTime, formatMonth, timeAgo } from '@/lib/format';

type Tab = 'reports' | 'disputes';
const REPORT_REASONS = ['Not a scam', 'Not enough detail', 'Names another person', 'Duplicate'];

/** Approved screen 21. Reporters and disputers are never identified to moderators. */
export function ModerationScreen(): ReactNode {
  const profile = useProfile();
  const allowed = profile.role === 'MODERATOR' || profile.role === 'ADMIN';
  const [tab, setTab] = useState<Tab>('reports');
  const [selected, setSelected] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const summary = useQuery({
    queryKey: keys.moderationSummary(),
    queryFn: ({ signal }) => apiData<ModerationSummaryDto>('/moderation/summary', { signal }),
    enabled: allowed,
  });
  const reports = useQuery({
    queryKey: keys.moderationQueue('reports'),
    queryFn: ({ signal }) =>
      api<ModerationQueueItemDto[], CursorPageMeta>('/moderation/reports', {
        query: { sort: 'oldest', limit: 50 },
        signal,
      }),
    enabled: allowed && tab === 'reports',
  });
  const disputes = useQuery({
    queryKey: keys.moderationQueue('disputes'),
    queryFn: ({ signal }) =>
      apiData<ModerationDisputeItemDto[]>('/moderation/disputes', { signal }),
    enabled: allowed && tab === 'disputes',
  });
  const header = (
    <PageHeader
      title="Moderation"
      description="Review reports and disputes against the rules. Reporters stay hidden, and every decision is logged."
    />
  );
  if (!allowed || (summary.isError && isForbidden(summary.error))) {
    return (
      <div className="grid gap-4">
        {header}
        <Forbidden error={summary.error ?? undefined} />
      </div>
    );
  }
  const s = summary.data;
  const queue = tab === 'reports' ? reports : disputes;
  const items: {
    id: string;
    reference: string;
    maskedNumber: string;
    line: string;
    at: string;
    flag: string | null;
  }[] =
    tab === 'reports'
      ? (reports.data?.data ?? []).map((r) => ({
          id: r.id,
          reference: r.reference,
          maskedNumber: r.maskedNumber,
          line: categoryLabel(r.category),
          at: r.submittedAt,
          flag: r.reReview ? 'Re-review' : null,
        }))
      : (disputes.data ?? []).map((d) => ({
          id: d.id,
          reference: d.reference,
          maskedNumber: d.maskedNumber,
          line: `${String(d.reportCount)} report${d.reportCount === 1 ? '' : 's'} · ${d.categories.map(categoryLabel).join(', ')}`,
          at: d.openedAt,
          flag: null,
        }));
  const current = items.find((i) => i.id === selected) ?? items[0] ?? null;
  const next = (decidedId: string, message: string): void => {
    setDone(message);
    const rest = items.filter((i) => i.id !== decidedId);
    setSelected(rest[0]?.id ?? null);
  };

  return (
    <div className="grid gap-4">
      {header}
      <section aria-label="Queue totals" className="grid grid-cols-3 gap-3">
        <Inset>
          <p className="text-sm text-muted">Pending reports</p>
          <p className="text-kpi font-semibold">{s?.pendingReports ?? '—'}</p>
        </Inset>
        <Inset>
          <p className="text-sm text-muted">Waiting over 3 days</p>
          <p
            className={cn(
              'text-kpi font-semibold',
              s && s.waitingOverThreeDays > 0 && 'text-warning',
            )}
          >
            {s?.waitingOverThreeDays ?? '—'}
          </p>
        </Inset>
        <Inset>
          <p className="text-sm text-muted">Open disputes</p>
          <p className="text-kpi font-semibold">{s?.openDisputes ?? '—'}</p>
        </Inset>
      </section>
      <Segmented<Tab>
        label="Queue"
        value={tab}
        onValueChange={(t) => {
          setTab(t);
          setSelected(null);
          setDone(null);
        }}
        options={[
          { value: 'reports', label: `Reports${s ? ` (${String(s.pendingReports)})` : ''}` },
          { value: 'disputes', label: `Disputes${s ? ` (${String(s.openDisputes)})` : ''}` },
        ]}
      />
      {done ? (
        <Banner tone="ok" icon={CircleCheck} title="Decision recorded">
          {done}
        </Banner>
      ) : null}
      <div className="grid items-start gap-3 lg:grid-cols-[340px_minmax(0,1fr)]">
        <Card>
          <CardHeader
            title={tab === 'reports' ? 'Pending reports' : 'Open disputes'}
            description="Oldest first"
          />
          {queue.isPending ? (
            <Skeleton className="h-40" />
          ) : queue.isError ? (
            <PanelError
              error={queue.error}
              title="Couldn't load the queue."
              onRetry={() => void queue.refetch()}
            />
          ) : items.length === 0 ? (
            <EmptyState
              icon={Inbox}
              title="Queue is empty"
              className="py-4"
              actions={
                tab === 'reports' && s && s.openDisputes > 0 ? (
                  <Button
                    onClick={() => {
                      setTab('disputes');
                    }}
                  >
                    Review {s.openDisputes} disputes
                  </Button>
                ) : null
              }
            >
              Nothing is waiting for a decision.
            </EmptyState>
          ) : (
            <ul className="grid gap-1.5">
              {items.map((i) => (
                <li key={i.id}>
                  <button
                    type="button"
                    aria-pressed={current?.id === i.id}
                    onClick={() => {
                      setSelected(i.id);
                    }}
                    className={cn(
                      'grid w-full gap-0.5 rounded-md border border-border bg-inset p-2.5 text-left',
                      current?.id === i.id && 'border-accent-fg',
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <b className="tabular-nums">{i.maskedNumber}</b>
                      {i.flag ? <Badge tone="info">{i.flag}</Badge> : null}
                      <span className="ml-auto text-xs text-muted">{timeAgo(i.at)}</span>
                    </span>
                    <span className="text-sm text-muted">
                      {i.reference} · {i.line}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
        {current ? (
          tab === 'reports' ? (
            <ReportReview key={current.id} id={current.id} onDecided={next} />
          ) : (
            <DisputeReview key={current.id} id={current.id} onDecided={next} />
          )
        ) : (
          <Card>
            <CardHeader title="Moderator rules" />
            <Rules />
          </Card>
        )}
      </div>
    </div>
  );
}

function Rules(): ReactNode {
  return (
    <ul className="grid list-disc gap-1 pl-5 text-sm text-muted">
      <li>Reporters and people who dispute stay hidden.</li>
      <li>Don&apos;t look up who uses a number, and don&apos;t call or text it.</li>
      <li>Approving a report doesn&apos;t prove the number belongs to a scammer.</li>
      <li>Every decision is logged. You can&apos;t review your own reports or disputes.</li>
    </ul>
  );
}

function useDecision(path: string, onDone: () => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { decision: string; reason: string }) =>
      apiData<unknown>(path, { method: 'POST', body }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['private', 'moderation'] });
      onDone();
    },
  });
}

function DecisionForm<T extends string>({
  options,
  quick,
  pending,
  error,
  onSubmit,
  note,
}: {
  options: { value: T; label: string }[];
  quick: string[];
  pending: boolean;
  error: unknown;
  onSubmit: (decision: T, reason: string) => void;
  note: string;
}): ReactNode {
  const [decision, setDecision] = useState<T | null>(null);
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  const short = reason.trim().length < REPORT_LIMITS.decisionReasonMinLength;
  return (
    <form
      noValidate
      className="grid gap-3 border-t border-border pt-3"
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (decision && !short) onSubmit(decision, reason.trim());
      }}
    >
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-semibold">Decision</legend>
        <div className="flex flex-wrap gap-2">
          {options.map((o) => (
            <label
              key={o.value}
              className="flex cursor-pointer items-center gap-2 rounded-md border border-border bg-inset px-3 py-2 has-checked:border-accent-fg has-focus-visible:outline-2 has-focus-visible:outline-accent-fg"
            >
              <input
                type="radio"
                name="decision"
                className="size-4 accent-primary"
                checked={decision === o.value}
                onChange={() => {
                  setDecision(o.value);
                }}
              />
              {o.label}
            </label>
          ))}
        </div>
      </fieldset>
      <Field
        label="Reason"
        hint={`${note} ${String(reason.trim().length)} / ${String(REPORT_LIMITS.decisionReasonMaxLength)}`}
      >
        <Textarea
          rows={3}
          maxLength={REPORT_LIMITS.decisionReasonMaxLength}
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
          }}
        />
      </Field>
      <div className="flex flex-wrap gap-1.5">
        {quick.map((q) => (
          <Button
            key={q}
            type="button"
            size="sm"
            variant="ghost"
            className="border-border"
            onClick={() => {
              setReason(reason ? `${reason.trim()} ${q}.` : `${q}.`);
            }}
          >
            {q}
          </Button>
        ))}
      </div>
      {tried && (!decision || short) ? (
        <Banner tone="error">
          {!decision ? 'Choose a decision. ' : ''}
          {short
            ? `Give a reason of at least ${String(REPORT_LIMITS.decisionReasonMinLength)} characters before recording a decision.`
            : ''}
        </Banner>
      ) : null}
      {error ? <PanelError error={error} title="The decision wasn't recorded." /> : null}
      <div>
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? 'Recording…' : 'Record decision'}
        </Button>
      </div>
    </form>
  );
}

function ReportReview({
  id,
  onDecided,
}: {
  id: string;
  onDecided: (id: string, message: string) => void;
}): ReactNode {
  const item = useQuery({
    queryKey: keys.moderationItem('reports', id),
    queryFn: ({ signal }) =>
      apiData<ModerationReportDto>(`/moderation/reports/${encodeURIComponent(id)}`, { signal }),
  });
  const [last, setLast] = useState<'APPROVE' | 'REJECT'>('APPROVE');
  const decide = useDecision(`/moderation/reports/${encodeURIComponent(id)}/review`, () => {
    onDecided(
      id,
      `${item.data?.reference ?? 'The report'} ${last === 'APPROVE' ? 'was approved' : "wasn't approved; the reporter can see the reason"}. It's in the audit log.`,
    );
  });
  if (item.isPending)
    return (
      <Card>
        <Skeleton className="h-72" />
      </Card>
    );
  if (item.isError)
    return (
      <Card>
        <PanelError
          error={item.error}
          title="Couldn't load the report."
          onRetry={() => void item.refetch()}
        />
      </Card>
    );
  const r = item.data;
  return (
    <Card>
      <CardHeader
        title={r.reference}
        description={`Submitted ${formatDateTime(r.submittedAt)}`}
        actions={r.reReview ? <Badge tone="info">Re-review</Badge> : null}
      />
      <div className="grid gap-3">
        <div className="grid gap-2 sm:grid-cols-3">
          <Inset>
            <p className="text-sm text-muted">Number</p>
            <p className="font-semibold tabular-nums">{r.maskedNumber}</p>
          </Inset>
          <Inset>
            <p className="text-sm text-muted">Category</p>
            <p className="font-semibold">{categoryLabel(r.category)}</p>
          </Inset>
          <Inset>
            <p className="text-sm text-muted">Current label</p>
            <SignalBadge label={r.numberContext.label} />
            <p className="mt-1 text-xs text-muted">
              {r.numberContext.pendingReports} pending · {r.numberContext.openDisputes} open
              disputes
            </p>
          </Inset>
        </div>
        <section>
          <h3 className="font-semibold">What happened</h3>
          <p className="mt-1 whitespace-pre-wrap">{r.description}</p>
          {r.redactedNumberCount > 0 ? (
            <p className="mt-1 text-xs text-muted">
              {r.redactedNumberCount} phone number{r.redactedNumberCount === 1 ? ' was' : 's were'}{' '}
              removed automatically.
            </p>
          ) : null}
          <p className="mt-1 text-sm text-muted">
            When: {r.incidentAt ? formatDate(r.incidentAt, true) : 'Not given'} · Region:{' '}
            {GHANA_REGIONS.find((g) => g.code === r.regionCode)?.name ?? 'Not given'}
          </p>
        </section>
        {r.previousReview ? (
          <Banner
            tone="neutral"
            title={`Earlier decision: ${r.previousReview.decision === 'APPROVE' ? 'approved' : 'not approved'} (${formatDate(r.previousReview.at)})`}
          >
            {r.previousReview.reason}
          </Banner>
        ) : null}
        <Rules />
        <DecisionForm<'APPROVE' | 'REJECT'>
          options={[
            { value: 'APPROVE', label: 'Approve' },
            { value: 'REJECT', label: 'Not approve' },
          ]}
          quick={REPORT_REASONS}
          pending={decide.isPending}
          error={decide.error}
          note="Required. The reporter sees it if the report isn't approved."
          onSubmit={(decision, reason) => {
            setLast(decision);
            decide.mutate({ decision, reason });
          }}
        />
      </div>
    </Card>
  );
}

function DisputeReview({
  id,
  onDecided,
}: {
  id: string;
  onDecided: (id: string, message: string) => void;
}): ReactNode {
  const item = useQuery({
    queryKey: keys.moderationItem('disputes', id),
    queryFn: ({ signal }) =>
      apiData<ModerationDisputeDto>(`/moderation/disputes/${encodeURIComponent(id)}`, { signal }),
  });
  const [last, setLast] = useState<'UPHOLD' | 'DISMISS'>('UPHOLD');
  const decide = useDecision(`/moderation/disputes/${encodeURIComponent(id)}/review`, () => {
    onDecided(
      id,
      `${item.data?.reference ?? 'The dispute'} was ${last === 'UPHOLD' ? 'upheld; the reports it lists stop counting' : 'dismissed; the reports keep counting'}. The person who disputed can see the reason.`,
    );
  });
  if (item.isPending)
    return (
      <Card>
        <Skeleton className="h-72" />
      </Card>
    );
  if (item.isError)
    return (
      <Card>
        <PanelError
          error={item.error}
          title="Couldn't load the dispute."
          onRetry={() => void item.refetch()}
        />
      </Card>
    );
  const d = item.data;
  return (
    <Card>
      <CardHeader
        title={d.reference}
        description={`Opened ${formatDateTime(d.openedAt)} · ${d.maskedNumber}`}
      />
      <div className="grid gap-3">
        <section>
          <h3 className="font-semibold">Statement</h3>
          <p className="mt-1 whitespace-pre-wrap">&ldquo;{d.statement}&rdquo;</p>
        </section>
        <section>
          <h3 className="font-semibold">Reports it covers</h3>
          <ul className="mt-1 grid gap-1 text-sm">
            {d.reports.map((r) => (
              <li key={r.reference}>
                {r.reference} · {categoryLabel(r.category)}
                {r.approvedMonth ? ` · approved ${formatMonth(r.approvedMonth)}` : ''}
              </li>
            ))}
          </ul>
        </section>
        <Banner tone="info">
          Numbers get recycled. If the reports are from before the person says they got the number,
          upholding is usually right.
        </Banner>
        <DecisionForm<'UPHOLD' | 'DISMISS'>
          options={[
            { value: 'UPHOLD', label: 'Uphold: stop counting reports' },
            { value: 'DISMISS', label: 'Dismiss: keep reports' },
          ]}
          quick={[
            'Number recently reassigned',
            'Reports predate the statement',
            'Not enough to overturn',
          ]}
          pending={decide.isPending}
          error={decide.error}
          note="Required. The person who disputed sees it."
          onSubmit={(decision, reason) => {
            setLast(decision);
            decide.mutate({ decision, reason });
          }}
        />
      </div>
    </Card>
  );
}
