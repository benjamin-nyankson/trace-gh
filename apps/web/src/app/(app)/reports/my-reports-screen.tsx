'use client';

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { GHANA_REGIONS, REPORT_LIMITS, type ReportCategory } from '@tracegh/constants';
import type {
  CursorPageMeta,
  DisputeDto,
  FraudReportDto,
  ReportTimelineEntryDto,
} from '@tracegh/types';
import { Flag, Gavel, Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { CategoryPicker } from '@/components/fraud/category-picker';
import { DISPUTE_STATUS, REPORT_STATUS } from '@/components/fraud/status';
import { PageHeader } from '@/components/shell/page-header';
import { PanelError, isNotFound } from '@/components/states/error-state';
import { Badge } from '@/components/ui/badge';
import { Banner } from '@/components/ui/banner';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardHeader, Inset } from '@/components/ui/card';
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { Textarea } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { TBody, THead, Table, Td, Th, Tr } from '@/components/ui/table';
import { api, apiData } from '@/lib/api/client';
import { keys } from '@/lib/api/keys';
import { categoryLabel, formatDate, formatDateTime } from '@/lib/format';
import { cn } from '@/lib/cn';

/** Approved screen 16. */
export function MyReportsScreen(): ReactNode {
  const params = useSearchParams();
  const router = useRouter();
  const selected = params.get('open');
  const [withdrawn, setWithdrawn] = useState<string | null>(null);
  const reports = useInfiniteQuery({
    queryKey: keys.reports('mine'),
    queryFn: ({ pageParam, signal }) =>
      api<FraudReportDto[], CursorPageMeta>('/reports/mine', {
        query: { limit: 20, cursor: pageParam },
        signal,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.meta?.nextCursor ?? undefined,
  });
  const disputes = useQuery({
    queryKey: keys.disputes(),
    queryFn: ({ signal }) => apiData<DisputeDto[]>('/disputes/mine', { signal }),
  });
  const items = reports.data?.pages.flatMap((p) => p.data) ?? [];
  const select = (id: string | null): void => {
    router.replace(id ? `/reports?open=${encodeURIComponent(id)}` : '/reports', { scroll: false });
  };

  return (
    <div className="grid gap-4">
      <PageHeader
        title="My reports"
        description="Reports you've sent and disputes you've raised. Only you and moderators can see them."
        tools={
          <Link
            href="/reports/new"
            className={buttonVariants({ variant: 'primary', className: 'page-tool' })}
          >
            <Plus aria-hidden="true" /> Report a number
          </Link>
        }
      />
      {withdrawn ? (
        <Banner tone="ok" title={`Report ${withdrawn} was withdrawn.`}>
          It won&apos;t be reviewed or counted. Its text was deleted; only the reference and dates
          are kept.
        </Banner>
      ) : null}
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="grid gap-3">
          <Card>
            <CardHeader title="Reports" description="Select a report to see its details." />
            {reports.isPending ? (
              <div className="grid gap-2" aria-busy="true" aria-label="Loading reports">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-11" />
                ))}
              </div>
            ) : reports.isError ? (
              <PanelError
                error={reports.error}
                title="Couldn't load your reports."
                onRetry={() => void reports.refetch()}
              />
            ) : items.length === 0 ? (
              <EmptyState
                icon={Flag}
                title="You haven't reported any numbers"
                actions={
                  <Link href="/reports/new" className={buttonVariants({ variant: 'primary' })}>
                    Report a number
                  </Link>
                }
              >
                If someone tried to scam you, a report helps warn others once a moderator reviews
                it.
              </EmptyState>
            ) : (
              <>
                <div className="max-md:hidden">
                  <Table caption="Your reports">
                    <THead>
                      <Tr>
                        <Th>Number</Th>
                        <Th>Category</Th>
                        <Th>Status</Th>
                        <Th>Sent</Th>
                      </Tr>
                    </THead>
                    <TBody>
                      {items.map((r) => (
                        <Tr
                          key={r.id}
                          aria-selected={selected === r.id}
                          className="cursor-pointer"
                          onClick={() => {
                            select(r.id);
                          }}
                        >
                          <Td>
                            <button
                              type="button"
                              className="text-left"
                              aria-pressed={selected === r.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                select(r.id);
                              }}
                            >
                              <b className="block font-semibold tabular-nums">{r.maskedNumber}</b>
                              <span className="block text-xs text-muted">{r.reference}</span>
                            </button>
                          </Td>
                          <Td>{categoryLabel(r.category)}</Td>
                          <Td>
                            <Badge tone={REPORT_STATUS[r.status].tone}>
                              {REPORT_STATUS[r.status].label}
                            </Badge>
                          </Td>
                          <Td className="whitespace-nowrap text-muted">
                            {formatDate(r.createdAt)}
                          </Td>
                        </Tr>
                      ))}
                    </TBody>
                  </Table>
                </div>
                <ul className="grid gap-2 md:hidden">
                  {items.map((r) => (
                    <li key={r.id}>
                      <button
                        type="button"
                        aria-pressed={selected === r.id}
                        onClick={() => {
                          select(r.id);
                        }}
                        className={cn(
                          'grid w-full grid-cols-[minmax(0,1fr)_auto] gap-1 rounded-md border border-border bg-inset p-3 text-left',
                          selected === r.id && 'border-accent-fg',
                        )}
                      >
                        <b className="font-semibold tabular-nums">{r.maskedNumber}</b>
                        <Badge tone={REPORT_STATUS[r.status].tone}>
                          {REPORT_STATUS[r.status].label}
                        </Badge>
                        <span className="text-sm text-muted">
                          {categoryLabel(r.category)} · {r.reference}
                        </span>
                        <span className="text-sm text-muted">{formatDate(r.createdAt)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
                {reports.hasNextPage ? (
                  <Button
                    size="sm"
                    className="mt-3"
                    disabled={reports.isFetchingNextPage}
                    onClick={() => void reports.fetchNextPage()}
                  >
                    {reports.isFetchingNextPage ? 'Loading…' : 'Load older'}
                  </Button>
                ) : null}
              </>
            )}
          </Card>
          <Card>
            <CardHeader
              title="Disputes I raised"
              description="When you say reports about your own number are wrong."
            />
            {disputes.isPending ? (
              <Skeleton className="h-16" />
            ) : disputes.isError ? (
              <PanelError
                error={disputes.error}
                title="Couldn't load your disputes."
                onRetry={() => void disputes.refetch()}
              />
            ) : disputes.data.length === 0 ? (
              <EmptyState icon={Gavel} title="No disputes" className="py-4">
                If your number has reports you think are wrong, open it in Scam checker and choose
                &ldquo;This is my number: dispute&rdquo;.
              </EmptyState>
            ) : (
              <ul className="grid gap-2">
                {disputes.data.map((d) => (
                  <li key={d.id} className="rounded-md border border-border bg-inset p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <b className="tabular-nums">{d.maskedNumber}</b>
                      <span className="text-sm text-muted">· {d.reference}</span>
                      <Badge tone={DISPUTE_STATUS[d.status].tone} className="ml-auto">
                        {DISPUTE_STATUS[d.status].label}
                      </Badge>
                    </div>
                    <p className="mt-1 text-sm text-muted">
                      Sent {formatDate(d.createdAt)}. &ldquo;{d.statement}&rdquo;
                    </p>
                    {d.status === 'OPEN' ? (
                      <p className="mt-1 text-sm text-muted">
                        While it&apos;s under review, people checking the number see &ldquo;Dispute
                        under review&rdquo;. Moderators usually reply within 7 days.
                      </p>
                    ) : d.decisionReason ? (
                      <p className="mt-1 text-sm">
                        <b>Moderator&apos;s reason:</b> {d.decisionReason}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
        <div className="grid gap-3">
          {selected ? (
            <ReportDetails
              key={selected}
              id={selected}
              onWithdrawn={(ref) => {
                setWithdrawn(ref);
                select(null);
              }}
            />
          ) : (
            <Card>
              <CardHeader title="Report details" />
              <p className="text-sm text-muted">Select a report to see its details.</p>
            </Card>
          )}
          <Card>
            <CardHeader title="Statuses" />
            <dl className="grid gap-2 text-sm">
              {Object.values(REPORT_STATUS).map((s) => (
                <div key={s.label} className="grid gap-1">
                  <dt>
                    <Badge tone={s.tone}>{s.label}</Badge>
                  </dt>
                  <dd className="text-muted">{s.help}</dd>
                </div>
              ))}
            </dl>
          </Card>
        </div>
      </div>
    </div>
  );
}

const TIMELINE: Record<ReportTimelineEntryDto['type'], string> = {
  SUBMITTED: 'Submitted for moderation',
  CORRECTED: 'Corrected',
  REVIEWED: 'Reviewed',
  REREVIEW_REQUESTED: 'Another review requested',
  WITHDRAWN: 'Withdrawn',
  SET_ASIDE: 'Set aside after a dispute',
};

function ReportDetails({
  id,
  onWithdrawn,
}: {
  id: string;
  onWithdrawn: (reference: string) => void;
}): ReactNode {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);
  const report = useQuery({
    queryKey: keys.report(id),
    queryFn: ({ signal }) =>
      apiData<FraudReportDto>(`/reports/${encodeURIComponent(id)}`, { signal }),
  });
  const refresh = (data: FraudReportDto): void => {
    queryClient.setQueryData(keys.report(id), data);
    void queryClient.invalidateQueries({ queryKey: keys.reports('mine') });
  };
  const withdraw = useMutation({
    mutationFn: () =>
      apiData<FraudReportDto>(`/reports/${encodeURIComponent(id)}/withdraw`, {
        method: 'POST',
        body: { confirm: true },
      }),
    onSuccess: (data) => {
      refresh(data);
      setConfirmWithdraw(false);
      onWithdrawn(data.reference);
    },
  });
  const rereview = useMutation({
    mutationFn: () =>
      apiData<FraudReportDto>(`/reports/${encodeURIComponent(id)}/review-request`, {
        method: 'POST',
      }),
    onSuccess: refresh,
  });

  if (report.isPending)
    return (
      <Card>
        <Skeleton className="h-60" />
      </Card>
    );
  if (report.isError) {
    return (
      <Card>
        <PanelError
          error={report.error}
          title={
            isNotFound(report.error) ? 'That report isn’t available.' : 'Couldn’t load the report.'
          }
          onRetry={() => void report.refetch()}
        />
      </Card>
    );
  }
  const r = report.data;
  const region = GHANA_REGIONS.find((g) => g.code === r.regionCode);
  const rejection = [...r.timeline]
    .reverse()
    .find((t) => t.type === 'REVIEWED' && t.decision === 'REJECT');
  return (
    <Card>
      <CardHeader
        title="Report details"
        description={r.reference}
        actions={<Badge tone={REPORT_STATUS[r.status].tone}>{REPORT_STATUS[r.status].label}</Badge>}
      />
      {editing ? (
        <CorrectForm
          report={r}
          onDone={(data) => {
            if (data) refresh(data);
            setEditing(false);
          }}
        />
      ) : (
        <>
          <Inset>
            <dl className="grid grid-cols-[96px_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-sm">
              <dt className="text-muted">Number</dt>
              <dd className="font-semibold tabular-nums">{r.maskedNumber}</dd>
              <dt className="text-muted">Category</dt>
              <dd>{categoryLabel(r.category)}</dd>
              <dt className="text-muted">When</dt>
              <dd>{r.incidentAt ? formatDate(r.incidentAt, true) : 'Not given'}</dd>
              <dt className="text-muted">Region</dt>
              <dd>{region?.name ?? 'Not given'}</dd>
            </dl>
          </Inset>
          {r.description ? (
            <p className="mt-3 text-sm whitespace-pre-wrap">{r.description}</p>
          ) : (
            <p className="mt-3 text-sm text-muted">The text of this report has been deleted.</p>
          )}
          {rejection?.reason ? (
            <Banner tone="neutral" className="mt-3" title="Moderator's reason:">
              {rejection.reason}
            </Banner>
          ) : null}
          <ol className="mt-3 grid gap-2 border-l border-border pl-4 text-sm">
            {r.timeline.map((t, i) => (
              <li key={`${t.type}-${String(i)}`}>
                <span className="block text-xs text-muted">{formatDateTime(t.at)}</span>
                <b>
                  {t.type === 'REVIEWED'
                    ? t.decision === 'APPROVE'
                      ? 'Approved'
                      : 'Not approved, with reason'
                    : TIMELINE[t.type]}
                </b>
              </li>
            ))}
            {r.status === 'PENDING' ? (
              <li className="text-muted">Waiting for a moderator</li>
            ) : null}
          </ol>
          {r.status === 'REJECTED' ? (
            <p className="mt-3 text-xs text-muted">
              Not-approved reports never count toward a number&apos;s label. Their text is deleted
              after {REPORT_LIMITS.rejectedTextDays} days.
            </p>
          ) : null}
          {r.canCorrect ? (
            <p className="mt-3 text-xs text-muted">
              While a report is pending you can fix the category or add details. The number
              can&apos;t be changed: withdraw and send a new report instead.
            </p>
          ) : null}
          {rereview.isError ? (
            <PanelError error={rereview.error} title="Couldn't ask for another review." />
          ) : null}
          <div className="mt-3 flex flex-wrap gap-2">
            {r.canCorrect ? (
              <Button
                size="sm"
                onClick={() => {
                  setEditing(true);
                }}
              >
                Correct or add details
              </Button>
            ) : null}
            {r.canRequestReview ? (
              <Button
                size="sm"
                disabled={rereview.isPending}
                onClick={() => {
                  rereview.mutate();
                }}
              >
                Ask for another review
              </Button>
            ) : null}
            {r.status === 'REJECTED' ? (
              <Link href="/reports/new" className={buttonVariants({ size: 'sm' })}>
                Report again
              </Link>
            ) : null}
            {r.canWithdraw ? (
              <Button
                size="sm"
                variant="danger-outline"
                onClick={() => {
                  setConfirmWithdraw(true);
                }}
              >
                Withdraw
              </Button>
            ) : null}
          </div>
        </>
      )}
      <Dialog open={confirmWithdraw} onOpenChange={setConfirmWithdraw}>
        <DialogContent
          title="Withdraw this report?"
          description={`Report ${r.reference} about ${r.maskedNumber} won't be reviewed or counted. Its text is deleted. This can't be undone, but you can send a new report later.`}
          footer={
            <>
              <DialogClose asChild>
                <Button>Keep report</Button>
              </DialogClose>
              <Button
                variant="danger"
                disabled={withdraw.isPending}
                onClick={() => {
                  withdraw.mutate();
                }}
              >
                Withdraw
              </Button>
            </>
          }
        >
          {withdraw.isError ? (
            <PanelError error={withdraw.error} title="Couldn't withdraw the report." />
          ) : null}
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function CorrectForm({
  report,
  onDone,
}: {
  report: FraudReportDto;
  onDone: (data: FraudReportDto | null) => void;
}): ReactNode {
  const [category, setCategory] = useState<ReportCategory>(report.category);
  const [description, setDescription] = useState(report.description ?? '');
  const len = description.trim().length;
  const short = len < REPORT_LIMITS.descriptionMinLength;
  const save = useMutation({
    mutationFn: () =>
      apiData<FraudReportDto>(`/reports/${encodeURIComponent(report.id)}`, {
        method: 'PATCH',
        body: { category, description: description.trim() },
      }),
    onSuccess: (data) => {
      onDone(data);
    },
  });
  return (
    <form
      noValidate
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!short) save.mutate();
      }}
    >
      <CategoryPicker compact value={category} onChange={setCategory} />
      <Field
        label="What happened"
        hint={`Don't include other people's personal data. ${String(len)} / ${String(REPORT_LIMITS.descriptionMaxLength)}`}
        error={
          short ? `At least ${String(REPORT_LIMITS.descriptionMinLength)} characters.` : undefined
        }
      >
        <Textarea
          rows={5}
          maxLength={REPORT_LIMITS.descriptionMaxLength}
          value={description}
          onChange={(e) => {
            setDescription(e.target.value);
          }}
        />
      </Field>
      {save.isError ? <PanelError error={save.error} title="Couldn't save your changes." /> : null}
      <div className="flex gap-2">
        <Button type="submit" variant="primary" size="sm" disabled={short || save.isPending}>
          Save changes
        </Button>
        <Button
          size="sm"
          onClick={() => {
            onDone(null);
          }}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
}
