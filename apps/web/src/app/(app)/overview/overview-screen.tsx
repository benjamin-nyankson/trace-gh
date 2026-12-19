'use client';

import { useQuery } from '@tanstack/react-query';
import type { ReportSignalLabel } from '@tracegh/constants';
import type { DashboardActivityDto, DashboardDto, NotificationDto } from '@tracegh/types';
import {
  Activity,
  Bell,
  ChartColumn,
  CircleDot,
  Clock,
  Flag,
  History,
  PieChart,
  Radio,
  Search,
  ShieldAlert,
  Smartphone,
  Timer,
  UserPlus,
  ArrowRight,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type { CSSProperties, ReactNode } from 'react';
import { Donut } from '@/components/charts/donut';
import { SIGNAL_STYLE } from '@/components/fraud/signal-badge';
import { GHANA_REGIONS, GHANA_VIEWBOX } from '@/components/landing/ghana-shape';
import { GhanaMap } from '@/components/map/ghana-map';
import { SHARING_LEGEND as LEGEND } from '@/components/map/sharing-legend';
import { NotificationLine } from '@/components/notifications/notification-line';
import { useNow, useStopSharing } from '@/components/sharing/sharing-engine';
import { PageHeader } from '@/components/shell/page-header';
import { PanelError } from '@/components/states/error-state';
import { Badge } from '@/components/ui/badge';
import { Banner } from '@/components/ui/banner';
import { BarList } from '@/components/ui/bar-list';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { KpiCard } from '@/components/ui/kpi-card';
import { Skeleton } from '@/components/ui/skeleton';
import { api, apiData } from '@/lib/api/client';
import { keys } from '@/lib/api/keys';
import { useProfile } from '@/lib/auth/signed-in';
import { formatShort, formatTime, scopeLabel, timeAgo, timeLeft } from '@/lib/format';
import { useSessions } from '@/lib/queries';
import { useMapPage } from '@/lib/sharing/use-map-page';
import { useSessionLocations, type SessionLocation } from '@/lib/sharing/use-session-locations';
import { useOnline } from '@/lib/use-online';

const ACTIVITY_ICON: Record<DashboardActivityDto['type'], { icon: LucideIcon; tone: string }> = {
  LOOKUP: { icon: Search, tone: 'text-accent-fg' },
  SCAM_CHECK: { icon: ShieldAlert, tone: 'text-accent-fg' },
  REPORT_SUBMITTED: { icon: Flag, tone: 'text-warning' },
  SHARE_INVITED: { icon: UserPlus, tone: 'text-primary-fg' },
  DEVICE_ENROLLED: { icon: Smartphone, tone: 'text-primary-fg' },
};
const ACTIVITY_TITLE: Record<DashboardActivityDto['type'], (subject: string) => string> = {
  LOOKUP: (s) => `Looked up ${s}`,
  SCAM_CHECK: (s) => `Checked ${s} for reports`,
  REPORT_SUBMITTED: (s) => `Report ${s} sent`,
  SHARE_INVITED: (s) => `Started a share from ${s}`,
  DEVICE_ENROLLED: (s) => `Enrolled ${s}`,
};

/** Entrance delay for the staggered fade-up (CSS variable read by .lp-in). */
function delay(seconds: number): CSSProperties {
  return { '--d': `${String(seconds)}s` } as CSSProperties;
}

const QUICK_ACTIONS = [
  { href: '/lookup', label: 'Look up a number', icon: Search, primary: true },
  { href: '/fraud', label: 'Check for scam reports', icon: ShieldAlert, primary: false },
  { href: '/live/share', label: 'Share my location', icon: Radio, primary: false },
] as const;

function PanelSkeleton({ rows = 4 }: { rows?: number }): ReactNode {
  return (
    <div className="grid gap-2" aria-busy="true">
      <span className="sr-only">Loading</span>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-9" />
      ))}
    </div>
  );
}

function ListRow({
  icon: Icon,
  tone,
  title,
  detail,
  time,
  unread = false,
}: {
  icon: LucideIcon;
  tone: string;
  title: ReactNode;
  detail?: ReactNode;
  time: string;
  unread?: boolean;
}): ReactNode {
  return (
    <li className="flex items-start gap-2.5 py-1.5">
      <span className={`grid size-7 shrink-0 place-items-center rounded-md bg-inset ${tone}`}>
        <Icon aria-hidden="true" className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <b className="block truncate font-medium">
          {unread ? <span className="sr-only">Unread: </span> : null}
          {title}
        </b>
        {detail ? <span className="block truncate text-sm text-muted">{detail}</span> : null}
      </span>
      <time className="shrink-0 text-xs text-muted">{time}</time>
    </li>
  );
}

function SessionCard({ item, now }: { item: SessionLocation; now: number }): ReactNode {
  const { session, location } = item;
  const { stop, pending } = useStopSharing();
  const owner = session.role === 'OWNER';
  const other = owner ? session.viewer : session.owner;
  const name = other.displayName ?? other.email;
  const point = location?.point ?? null;
  const stale = location?.stale ?? false;
  return (
    <li className="grid gap-1.5 rounded-md border border-border bg-inset p-2.5">
      <div className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className="grid size-8 shrink-0 place-items-center rounded-full bg-accent/20 font-semibold text-accent-fg"
        >
          {name.slice(0, 1).toUpperCase()}
        </span>
        <span className="min-w-0 flex-1">
          <b className="block truncate">{owner ? `You → ${name}` : name}</b>
          <span className="block truncate text-sm text-muted">
            {owner ? 'You are sharing' : 'Shared with you'} · {session.device.label} ·{' '}
            {scopeLabel(session.historyEnabled)}
          </span>
        </span>
        {stale ? (
          <Badge tone="warn">
            <Clock aria-hidden="true" />
            Stale
          </Badge>
        ) : (
          <Badge tone="ok">
            <CircleDot aria-hidden="true" />
            Active
          </Badge>
        )}
      </div>
      <p className="text-sm text-muted">
        {point
          ? stale
            ? `Last update ${timeAgo(point.capturedAt, now)}, not live`
            : `Captured ${formatTime(point.capturedAt)} (${timeAgo(point.capturedAt, now)}) · ±${String(Math.round(point.accuracyM))} m`
          : 'No location received yet'}
      </p>
      <div className="flex items-center gap-2 text-sm">
        <Timer aria-hidden="true" className="size-4 text-muted" />
        <span>{timeLeft(session.expiresAt, now)}</span>
        <Button
          size="sm"
          variant={owner ? 'danger' : 'ghost'}
          className="ml-auto"
          disabled={pending}
          onClick={() => {
            stop(session);
          }}
        >
          {owner ? 'Stop sharing' : 'Stop viewing'}
        </Button>
      </div>
    </li>
  );
}

/** Approved screen 05. Every figure comes from the signed-in account or moderated totals. */
export function OverviewScreen(): ReactNode {
  useMapPage();
  const profile = useProfile();
  const params = useSearchParams();
  const online = useOnline();
  const now = useNow();
  const dashboard = useQuery({
    queryKey: keys.dashboard(),
    queryFn: () => apiData<DashboardDto>('/dashboard'),
  });
  const sessions = useSessions();
  const alerts = useQuery({
    queryKey: [...keys.notifications('all'), 'overview'],
    queryFn: () => api<NotificationDto[]>('/notifications', { query: { limit: 4 } }),
    select: (r) => r.data,
  });
  const open = (sessions.data ?? []).filter((s) => s.status === 'ACTIVE');
  const { items, points } = useSessionLocations(open);

  const d = dashboard.data;
  const k = d?.kpis;
  const loading = dashboard.isLoading;
  const failed = dashboard.isError;
  const value = (v: number | undefined): string =>
    failed ? '—' : v === undefined ? '…' : String(v);
  const delta = k ? k.lookups7d - k.lookupsPrev7d : 0;

  const kpis = [
    {
      label: 'My lookups (7 days)',
      icon: Search,
      value: value(k?.lookups7d),
      note: failed
        ? 'Unavailable'
        : k && k.lookups7d + k.lookupsPrev7d > 0
          ? `${delta >= 0 ? '▲' : '▼'} ${String(Math.abs(delta))} vs prev. 7 days`
          : 'No lookups yet',
    },
    {
      label: 'Saved history',
      icon: History,
      value: value(k?.savedHistory),
      note: 'Masked · kept 7 days',
    },
    {
      label: 'Enrolled devices',
      icon: Smartphone,
      value: value(k?.enrolledDevices),
      note: k?.devicesLastSeenAt
        ? `Last seen ${timeAgo(k.devicesLastSeenAt, now)}`
        : k?.enrolledDevices === 0
          ? 'Enroll this device'
          : undefined,
    },
    {
      label: 'Active shares',
      icon: Radio,
      value: value(k ? k.sharing + k.viewing : undefined),
      note: k
        ? k.sharing + k.viewing === 0
          ? 'Nothing shared'
          : `${String(k.sharing)} sharing · ${String(k.viewing)} viewing`
        : undefined,
    },
    {
      label: 'My reports',
      icon: Flag,
      value: failed ? '—' : k ? `${String(k.reportsPending)} / ${String(k.reportsApproved)}` : '…',
      note: 'Pending / approved',
    },
    {
      label: 'Unread alerts',
      icon: Bell,
      value: value(k?.unreadNotifications),
      note: 'Notifications',
    },
  ];

  const retry = (): void => {
    void dashboard.refetch();
  };

  const firstName = profile.displayName.trim().split(/\s+/)[0] ?? profile.displayName;

  return (
    <div className="relative isolate flex flex-col gap-3 overflow-x-clip">
      <div aria-hidden="true" className="lp-aurora opacity-50" />
      <PageHeader
        title="Overview"
        description="Your lookups, consented sharing and safety signals"
      />
      {params.get('welcome') ? (
        <Banner tone="ok" title={`Welcome, ${profile.displayName}.`}>
          Your account is ready. Look up a number, or enroll this device to share your location
          later.
        </Banner>
      ) : null}
      {profile.verifiedAt === null ? (
        <Banner tone="info" title="Verify your email to report numbers and share your location">
          Email verification isn&apos;t available in this demo because no email service is set up.
          You can still look up and check numbers.
        </Banner>
      ) : null}

      <section
        aria-labelledby="welcome-h"
        className="lp-in lp-welcome relative overflow-hidden rounded-xl border px-4 py-4 md:px-5"
      >
        <svg
          aria-hidden="true"
          viewBox={GHANA_VIEWBOX}
          className="pointer-events-none absolute -top-6 right-2 h-[150%] opacity-[0.12] max-sm:hidden"
          fill="none"
        >
          {GHANA_REGIONS.map((region) => (
            <path key={region.name} d={region.d} stroke="var(--primary-fg)" strokeWidth="1.5" />
          ))}
        </svg>
        <div className="relative flex flex-wrap items-center gap-x-6 gap-y-3">
          <div className="min-w-0 flex-[1_1_280px]">
            <p className="mb-1.5 inline-flex items-center gap-2 rounded-full border border-primary-fg/30 bg-primary/15 px-2.5 py-0.5 text-xs font-semibold text-primary-fg">
              <span
                aria-hidden="true"
                className="size-1.5 animate-pulse-dot rounded-full bg-primary-fg"
              />
              Your safety dashboard
            </p>
            <h2 id="welcome-h" className="text-xl font-bold tracking-[-0.02em]">
              Welcome back, <span className="lp-gradient-text">{firstName}</span>
            </h2>
            <p className="text-pretty text-muted">
              Check a number, see moderated reports, or share your location with someone you trust.
            </p>
          </div>
          <nav aria-label="Quick actions" className="flex flex-wrap gap-2 max-sm:w-full">
            {QUICK_ACTIONS.map(({ href, label, icon: Icon, primary }) => (
              <Link
                key={href}
                href={href}
                className={`${buttonVariants(primary ? { variant: 'primary' } : {})} group max-sm:flex-[1_1_100%]`}
              >
                <Icon aria-hidden="true" className="size-4" />
                {label}
                <ArrowRight
                  aria-hidden="true"
                  className="size-3.5 transition-transform group-hover:translate-x-0.5"
                />
              </Link>
            ))}
          </nav>
        </div>
      </section>

      <section
        aria-label="Key figures"
        className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-6"
      >
        {kpis.map((kpi, i) =>
          loading ? (
            <Skeleton key={kpi.label} className="h-24" />
          ) : (
            <div key={kpi.label} className="lp-in" style={delay(0.08 + i * 0.05)}>
              <KpiCard
                variant="glow"
                label={kpi.label}
                icon={kpi.icon}
                value={kpi.value}
                note={kpi.note}
              />
            </div>
          ),
        )}
      </section>
      {failed ? (
        <PanelError error={dashboard.error} onRetry={retry} title="Couldn't load your figures." />
      ) : null}

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(300px,1fr)]">
        <Card className="lp-panel lp-in flex flex-col p-0" style={delay(0.3)}>
          <CardHeader
            className="mb-0 px-4 pt-3.5 pb-3"
            title="Ghana · authorized shared locations"
            description="Only devices whose owners consented to share with you. Phone numbers are never placed on this map."
          />
          <GhanaMap
            label="Map of Ghana with authorised shared locations"
            className="m-3 mt-0 h-90 lg:h-[460px]"
            {...(points.length > 0 ? { legend: LEGEND } : {})}
            points={online ? points : []}
            fitKey={points.map((p) => p.id).join(',')}
            {...(!online
              ? { overlayNote: 'Shared locations are hidden while you are offline.' }
              : points.length === 0
                ? {
                    overlayNote:
                      'No shared locations right now. Locations appear only during an active share.',
                  }
                : {})}
          />
        </Card>

        <div className="grid content-start gap-3">
          <Card className="lp-panel lp-in" style={delay(0.38)}>
            <CardHeader
              title="Active sharing"
              description="Consented sessions · stop any time"
              actions={
                <Link href="/live" className={buttonVariants({ size: 'sm' })}>
                  Manage
                </Link>
              }
            />
            {!online ? (
              <EmptyState icon={Radio} title="Sharing details hidden offline">
                Reconnect to see live sessions.
              </EmptyState>
            ) : sessions.isLoading ? (
              <PanelSkeleton rows={2} />
            ) : sessions.isError ? (
              <PanelError
                error={sessions.error}
                onRetry={() => {
                  void sessions.refetch();
                }}
              />
            ) : items.length === 0 ? (
              <EmptyState
                icon={Radio}
                title="No active sharing"
                actions={
                  <Link href="/live/share" className={buttonVariants({ size: 'sm' })}>
                    {k?.enrolledDevices === 0 ? 'Enroll a device' : 'Share my location'}
                  </Link>
                }
              >
                Share a device with one named person for a fixed time. Both of you must agree.
              </EmptyState>
            ) : (
              <ul className="grid gap-2">
                {items.slice(0, 2).map((item) => (
                  <SessionCard key={item.session.id} item={item} now={now} />
                ))}
                {items.length > 2 ? (
                  <li>
                    <Link href="/live">View all {items.length}</Link>
                  </li>
                ) : null}
              </ul>
            )}
          </Card>
          <Card className="lp-panel lp-in" style={delay(0.46)}>
            <CardHeader title="Recent activity" description="Your account · Africa/Accra time" />
            {loading ? (
              <PanelSkeleton />
            ) : failed ? (
              <PanelError error={dashboard.error} onRetry={retry} />
            ) : !d || d.activity.length === 0 ? (
              <EmptyState
                icon={Activity}
                title="No activity yet"
                actions={
                  <Link href="/lookup" className={buttonVariants({ size: 'sm' })}>
                    Look up a number
                  </Link>
                }
              >
                Saved lookups, reports and sharing events will appear here.
              </EmptyState>
            ) : (
              <ul className="divide-y divide-border">
                {d.activity.slice(0, 5).map((a, i) => {
                  const { icon, tone } = ACTIVITY_ICON[a.type];
                  return (
                    <ListRow
                      key={`${a.type}-${a.at}-${String(i)}`}
                      icon={icon}
                      tone={tone}
                      title={ACTIVITY_TITLE[a.type](a.subject)}
                      detail={a.detail}
                      time={formatShort(a.at)}
                    />
                  );
                })}
              </ul>
            )}
          </Card>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        <Card className="lp-panel lp-in" style={delay(0.56)}>
          <CardHeader
            title="Original allocation of my lookups"
            description={
              <span className="whitespace-nowrap">
                Not current carrier{d?.datasetVersion ? ` · ${d.datasetVersion}` : ''}
              </span>
            }
          />
          {loading ? (
            <PanelSkeleton />
          ) : failed ? (
            <PanelError error={dashboard.error} onRetry={retry} />
          ) : !d || d.allocation.length === 0 ? (
            <EmptyState icon={ChartColumn} title="No saved lookups">
              Original allocation of numbers you save to history is summarised here.
            </EmptyState>
          ) : (
            <>
              <BarList
                label="Original allocation of saved lookups"
                items={d.allocation.map((a) => ({
                  key: a.key,
                  label: a.label,
                  value: a.count,
                  tone: a.key === 'Unknown' ? 'muted' : 'accent',
                }))}
              />
              <p className="mt-2 text-xs text-muted">
                Range assignee in the cited NCA dataset. Numbers can be ported. Saved lookups from
                the last 7 days.
              </p>
            </>
          )}
        </Card>
        <Card className="lp-panel lp-in" style={delay(0.62)}>
          <CardHeader
            title="Moderated report categories"
            description="Platform-wide · approved reports"
          />
          {loading ? (
            <PanelSkeleton />
          ) : failed ? (
            <PanelError error={dashboard.error} onRetry={retry} />
          ) : !d || d.categories.items.length === 0 ? (
            <EmptyState icon={ChartColumn} title="Not enough data">
              Categories appear once at least {d?.categories.threshold ?? 10} approved reports share
              one.
            </EmptyState>
          ) : (
            <>
              <BarList
                label="Approved reports by category"
                items={d.categories.items.map((c) => ({
                  key: c.key,
                  label: c.label,
                  value: c.count,
                }))}
              />
              {d.categories.suppressed > 0 ? (
                <p className="mt-2 text-xs text-muted">
                  {d.categories.suppressed} smaller{' '}
                  {d.categories.suppressed === 1 ? 'category' : 'categories'} hidden (under{' '}
                  {d.categories.threshold} reports).
                </p>
              ) : null}
            </>
          )}
        </Card>
        <Card className="lp-panel lp-in" style={delay(0.68)}>
          <CardHeader
            title="Report signals in my lookups"
            description="Last 7 days · allegations, not proof"
          />
          {loading ? (
            <PanelSkeleton />
          ) : failed ? (
            <PanelError error={dashboard.error} onRetry={retry} />
          ) : !d || d.signals.length === 0 ? (
            <EmptyState icon={PieChart} title="No signals yet">
              Report signal labels for numbers you save to history will appear here.
            </EmptyState>
          ) : (
            <Donut
              label="Report signal labels of saved lookups"
              slices={d.signals.map((s) => {
                const style = SIGNAL_STYLE[s.key as ReportSignalLabel];
                const Icon = style.icon;
                return {
                  key: s.key,
                  label: s.label,
                  value: s.count,
                  color: style.color,
                  icon: <Icon aria-hidden="true" className="size-4" />,
                };
              })}
            />
          )}
        </Card>
        <Card className="lp-panel lp-in" style={delay(0.74)}>
          <CardHeader
            title="Recent alerts"
            description="Safe events only · no locations"
            actions={
              <Link href="/notifications" className="text-sm">
                View all
              </Link>
            }
          />
          {alerts.isLoading ? (
            <PanelSkeleton />
          ) : alerts.isError ? (
            <PanelError
              error={alerts.error}
              onRetry={() => {
                void alerts.refetch();
              }}
            />
          ) : (alerts.data ?? []).length === 0 ? (
            <EmptyState icon={Bell} title="No alerts">
              We&apos;ll notify you about report reviews, invitations and new sign-ins.
            </EmptyState>
          ) : (
            <ul className="divide-y divide-border">
              {(alerts.data ?? []).map((n) => (
                <NotificationLine key={n.id} notification={n} compact />
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
