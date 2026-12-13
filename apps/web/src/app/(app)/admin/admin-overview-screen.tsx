'use client';

import { useQuery } from '@tanstack/react-query';
import type { AdminOverviewDto } from '@tracegh/types';
import { Activity, Flag, Gavel, Radio, Search, Smartphone, Users } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { DayLineChart } from '@/components/charts/day-line-chart';
import { PageHeader } from '@/components/shell/page-header';
import { Forbidden, PanelError, isForbidden } from '@/components/states/error-state';
import { Badge } from '@/components/ui/badge';
import { BarList } from '@/components/ui/bar-list';
import { Card, CardHeader } from '@/components/ui/card';
import { KpiCard } from '@/components/ui/kpi-card';
import { Segmented } from '@/components/ui/segmented';
import { Skeleton } from '@/components/ui/skeleton';
import { apiData } from '@/lib/api/client';
import { keys } from '@/lib/api/keys';
import { useProfile } from '@/lib/auth/signed-in';
import { formatCount, formatShort, timeAgo } from '@/lib/format';

type Period = '7' | '14' | '30';

/** Approved screen 20. Admins only; totals, never people, numbers or locations. */
export function AdminOverviewScreen(): ReactNode {
  const profile = useProfile();
  const [period, setPeriod] = useState<Period>('7');
  const allowed = profile.role === 'ADMIN';
  const overview = useQuery({
    queryKey: keys.adminOverview(Number(period)),
    queryFn: ({ signal }) =>
      apiData<AdminOverviewDto>('/admin/overview', { query: { period }, signal }),
    enabled: allowed,
  });
  const header = (
    <PageHeader
      title="Admin overview"
      description="Totals across TraceGH. Counts only: no people, numbers or locations."
      tools={
        allowed ? (
          <Segmented<Period>
            label="Period"
            className="page-tool"
            value={period}
            onValueChange={setPeriod}
            options={[
              { value: '7', label: '7 days' },
              { value: '14', label: '14 days' },
              { value: '30', label: '30 days' },
            ]}
          />
        ) : null
      }
    />
  );
  if (!allowed || (overview.isError && isForbidden(overview.error))) {
    return (
      <div className="grid gap-4">
        {header}
        <Forbidden
          error={overview.error ?? undefined}
          message="The admin overview is only for administrators. If you think you should have access, ask the person who runs this TraceGH demo."
        />
      </div>
    );
  }
  const d = overview.data;
  const k = d?.kpis;
  const v = (n: number | undefined): string => (n === undefined ? '—' : formatCount(n));
  const change =
    k && k.lookupsYesterday > 0
      ? Math.round(((k.lookupsToday - k.lookupsYesterday) / k.lookupsYesterday) * 100)
      : null;
  const today = d?.lookupsPerDay.at(-1);
  return (
    <div className="grid gap-4">
      {header}
      {overview.isError ? (
        <PanelError
          error={overview.error}
          title="Couldn't load the totals."
          onRetry={() => void overview.refetch()}
        />
      ) : null}
      <section aria-label="Totals" className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {overview.isPending ? (
          Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-24" />)
        ) : (
          <>
            <KpiCard
              label="Registered users"
              icon={Users}
              value={v(k?.users)}
              note={k ? `+${formatCount(k.usersNewInPeriod)} this period` : undefined}
            />
            <KpiCard
              label="Lookups today"
              icon={Search}
              value={v(k?.lookupsToday)}
              note={
                change === null
                  ? 'No lookups yesterday'
                  : `${change >= 0 ? '+' : ''}${String(change)}% vs yesterday`
              }
            />
            <KpiCard
              label="Reports pending"
              icon={Flag}
              value={v(k?.reportsPending)}
              noteTone={k && k.reportsPendingOverThreeDays > 0 ? 'warn' : 'muted'}
              note={
                k ? `${formatCount(k.reportsPendingOverThreeDays)} older than 3 days` : undefined
              }
            />
            <KpiCard
              label="Active shares"
              icon={Radio}
              value={v(k?.activeShares)}
              note="Count only"
            />
            <KpiCard
              label="Enrolled devices"
              icon={Smartphone}
              value={v(k?.enrolledDevices)}
              note={k ? `+${formatCount(k.devicesNewInPeriod)} this period` : undefined}
            />
            <KpiCard
              label="Open disputes"
              icon={Gavel}
              value={v(k?.openDisputes)}
              note={
                k?.oldestOpenDisputeAt
                  ? `Oldest ${timeAgo(k.oldestOpenDisputeAt).replace(' ago', '')}`
                  : 'None waiting'
              }
            />
          </>
        )}
      </section>
      <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(300px,1fr)]">
        <Card>
          <CardHeader
            title="Lookups per day"
            description={`Last 14 days · all users combined${today ? ` · today ${formatCount(today.count)}` : ''}`}
          />
          {overview.isPending ? (
            <Skeleton className="h-56" />
          ) : d?.lookupsPerDay.some((p) => p.count > 0) ? (
            <DayLineChart data={d.lookupsPerDay} label="Lookups per day, last 14 days" />
          ) : (
            <p className="py-10 text-center text-muted">No data to show</p>
          )}
        </Card>
        <div className="grid gap-3">
          <Card>
            <CardHeader
              title="System health"
              actions={
                <Badge tone="ok">
                  <Activity aria-hidden="true" />
                  Live
                </Badge>
              }
            />
            {d ? (
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-sm">
                <dt className="text-muted">API</dt>
                <dd className="text-right font-semibold">Up</dd>
                <dt className="text-muted">Database</dt>
                <dd
                  className={
                    d.health.database === 'up'
                      ? 'text-right font-semibold'
                      : 'text-right font-semibold text-danger'
                  }
                >
                  {d.health.database === 'up' ? 'Ready' : 'Not responding'}
                </dd>
                <dt className="text-muted">Live updates</dt>
                <dd
                  className={
                    d.health.liveUpdates === 'up'
                      ? 'text-right font-semibold'
                      : 'text-right font-semibold text-danger'
                  }
                >
                  {d.health.liveUpdates === 'up' ? 'Connected' : 'Not running'}
                </dd>
                <dt className="text-muted">Allocation dataset</dt>
                <dd className="text-right font-semibold">
                  {d.health.datasetVersion ?? 'Not imported'}
                </dd>
                <dt className="text-muted">Last cleanup job</dt>
                <dd className="text-right font-semibold">
                  {d.health.lastCleanupAt
                    ? formatShort(d.health.lastCleanupAt)
                    : 'Not since restart'}
                </dd>
              </dl>
            ) : (
              <Skeleton className="h-28" />
            )}
          </Card>
          <Card>
            <CardHeader title="Not shown here" />
            <ul className="grid gap-2 text-sm">
              <li>
                <b className="block">No locations</b>
                <span className="text-muted">
                  Being an admin doesn&apos;t give access to anyone&apos;s shared location or
                  trails.
                </span>
              </li>
              <li>
                <b className="block">No individual users</b>
                <span className="text-muted">
                  Only totals. No names, emails or per-user activity.
                </span>
              </li>
              <li>
                <b className="block">No looked-up numbers</b>
                <span className="text-muted">Lookups are counted, never listed.</span>
              </li>
            </ul>
          </Card>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <Card>
          <CardHeader title="Reports by status" description="This period" />
          {d ? (
            <Breakdown items={d.reportsByStatus} label="Reports by status" tone="accent" />
          ) : (
            <Skeleton className="h-28" />
          )}
        </Card>
        <Card>
          <CardHeader title="Moderation queue age" description="Pending reports and disputes" />
          {d ? (
            <Breakdown items={d.queueAge} label="Moderation queue age" tone="warning" />
          ) : (
            <Skeleton className="h-28" />
          )}
        </Card>
        <Card>
          <CardHeader title="Shares started" description="This period, by length chosen" />
          {d ? (
            <Breakdown items={d.sharesByDuration} label="Shares started by length" tone="primary" />
          ) : (
            <Skeleton className="h-28" />
          )}
        </Card>
      </div>
    </div>
  );
}

function Breakdown({
  items,
  label,
  tone,
}: {
  items: AdminOverviewDto['reportsByStatus'];
  label: string;
  tone: 'accent' | 'warning' | 'primary';
}): ReactNode {
  if (items.every((i) => i.count === 0))
    return <p className="text-sm text-muted">No data to show.</p>;
  return (
    <BarList
      label={label}
      items={items.map((i) => ({
        key: i.key,
        label: i.label,
        value: i.count,
        display: formatCount(i.count),
        tone,
      }))}
    />
  );
}
