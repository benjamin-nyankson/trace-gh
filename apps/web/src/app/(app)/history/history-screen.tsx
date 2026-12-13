'use client';

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CursorPageMeta, LocationPointDto, TrailSummaryDto } from '@tracegh/types';
import { History, MapPinOff, Share2, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { GhanaMap } from '@/components/map/ghana-map';
import { otherName } from '@/components/sharing/session-row';
import { PageHeader } from '@/components/shell/page-header';
import { PanelError } from '@/components/states/error-state';
import { Banner } from '@/components/ui/banner';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardHeader, Inset } from '@/components/ui/card';
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { TBody, THead, Table, Td, Th, Tr } from '@/components/ui/table';
import { api, apiData } from '@/lib/api/client';
import { keys } from '@/lib/api/keys';
import { formatDate, formatDateTime, formatTime, scopeLabel, TIME_ZONE } from '@/lib/format';
import type { MapPoint } from '@/lib/map/style';
import { useMapPage } from '@/lib/sharing/use-map-page';

type Range = 'all' | 'hour' | 'today' | 'custom';
const PAGE_ROWS = 8;

function sessionLabel(t: TrailSummaryDto): string {
  const s = t.session;
  const when =
    t.firstPointAt && t.lastPointAt
      ? `${formatDate(t.firstPointAt)} ${formatTime(t.firstPointAt)}–${formatTime(t.lastPointAt)}`
      : formatDate(s.createdAt);
  const tail = !s.historyEnabled ? ' · live only' : t.pointCount === 0 ? ' · no points kept' : '';
  return `${s.device.label} → ${otherName(s)} · ${when}${tail}`;
}

function gap(a: LocationPointDto, b: LocationPointDto | undefined): string {
  if (!b) return '—';
  const s = Math.round(
    (new Date(a.capturedAt).getTime() - new Date(b.capturedAt).getTime()) / 1000,
  );
  return s < 60 ? `${String(s)} s` : `${String(Math.round(s / 60))} min`;
}

function startOfTodayIso(): string {
  const day = new Date().toLocaleDateString('en-CA', { timeZone: TIME_ZONE });
  return new Date(`${day}T00:00:00Z`).toISOString(); // Africa/Accra is UTC+0
}

/** Approved screen 11. Only the owner's own trails; nothing shared with you is kept here. */
export function HistoryScreen(): ReactNode {
  useMapPage();
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [range, setRange] = useState<Range>('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [applied, setApplied] = useState<{ from?: string; to?: string }>({});
  // Fixed when the range is picked, so render stays pure and the query key is stable.
  const [rangeSpan, setRangeSpan] = useState<{ from?: string; to?: string }>({});
  const [rows, setRows] = useState(PAGE_ROWS);
  const [confirm, setConfirm] = useState(false);
  const [deleted, setDeleted] = useState<string | null>(null);

  const trails = useQuery({
    queryKey: keys.trails(),
    queryFn: ({ signal }) => apiData<TrailSummaryDto[]>('/sessions/trails', { signal }),
  });
  const list = trails.data ?? [];
  const selected =
    list.find((t) => t.session.id === selectedId) ??
    list.find((t) => t.pointCount > 0) ??
    list[0] ??
    null;
  const sid = selected?.session.id ?? null;
  const canLoad = selected !== null && selected.session.historyEnabled && selected.pointCount > 0;

  const span = range === 'custom' ? applied : range === 'all' ? {} : rangeSpan;
  const points = useInfiniteQuery({
    queryKey: [...keys.history(sid ?? 'none'), range, span.from ?? '', span.to ?? ''],
    queryFn: ({ pageParam, signal }) =>
      api<LocationPointDto[], CursorPageMeta>(
        `/sessions/${encodeURIComponent(sid ?? '')}/history`,
        {
          query: { limit: 100, cursor: pageParam, ...span },
          signal,
        },
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.meta?.nextCursor ?? undefined,
    enabled: canLoad,
  });
  const all = useMemo(() => points.data?.pages.flatMap((p) => p.data) ?? [], [points.data]);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = points;
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);
  const newest = [...all].reverse();
  const trail = all.map((p) => [p.longitude, p.latitude] as [number, number]);
  const lastPoint = all.at(-1);
  const mapPoints: MapPoint[] =
    lastPoint && sid
      ? [
          {
            id: sid,
            longitude: lastPoint.longitude,
            latitude: lastPoint.latitude,
            accuracyM: lastPoint.accuracyM,
            stale: true,
            kind: 'mine',
          },
        ]
      : [];

  const remove = useMutation({
    mutationFn: (id: string) =>
      apiData<{ deleted: number }>(`/sessions/${encodeURIComponent(id)}/history`, {
        method: 'DELETE',
      }),
    onSuccess: (r) => {
      setConfirm(false);
      if (selected)
        setDeleted(
          `${String(r.deleted)} points from ${sessionLabel(selected)} were permanently removed.`,
        );
      void queryClient.invalidateQueries({ queryKey: keys.trails() });
      queryClient.removeQueries({ queryKey: keys.history(sid ?? 'none') });
    },
  });
  const active = selected?.session.status === 'ACTIVE' || selected?.session.status === 'PENDING';

  let mapBody: ReactNode;
  if (trails.isPending) mapBody = <Skeleton className="m-3 mt-0 h-80" />;
  else if (!selected) mapBody = null;
  else if (!selected.session.historyEnabled) {
    mapBody = (
      <EmptyState
        icon={MapPinOff}
        title="No history for this session"
        actions={
          <Link href="/live/share" className={buttonVariants()}>
            <Share2 aria-hidden="true" />
            Share my location
          </Link>
        }
      >
        You shared &ldquo;Live only&rdquo; with {otherName(selected.session)} on{' '}
        {formatDate(selected.session.createdAt)}, so no trail was kept. To keep a trail, choose
        &ldquo;Live plus history&rdquo; when you start sharing.
      </EmptyState>
    );
  } else if (selected.pointCount === 0) {
    mapBody = (
      <EmptyState icon={MapPinOff} title="No points kept for this session">
        Nothing was recorded, the trail was deleted, or it passed the 7-day limit. Nobody can
        recover deleted points.
      </EmptyState>
    );
  } else if (points.isError) {
    mapBody = (
      <PanelError
        className="m-3"
        error={points.error}
        title="Couldn't load the trail."
        onRetry={() => void points.refetch()}
      />
    );
  } else if (points.isSuccess && all.length === 0) {
    mapBody = (
      <EmptyState
        icon={MapPinOff}
        title="No points in this time range"
        actions={
          <Button
            onClick={() => {
              setRange('all');
            }}
          >
            Show the whole session
          </Button>
        }
      >
        {selected.firstPointAt && selected.lastPointAt
          ? `This session's points run from ${formatDateTime(selected.firstPointAt)} to ${formatTime(selected.lastPointAt)}.`
          : null}
      </EmptyState>
    );
  } else {
    mapBody = (
      <GhanaMap
        label={`Map of Ghana with the trail from ${selected.session.device.label}`}
        className="m-3 mt-0 h-[420px]"
        points={mapPoints}
        trail={trail}
        fitKey={`${sid ?? ''}-${range}-${String(all.length > 0)}`}
      />
    );
  }

  return (
    <div className="grid gap-4">
      <PageHeader
        title="Location history"
        description="Trails from your own sharing sessions where you chose to keep history. Only you can see them after a session ends."
      />
      {deleted ? (
        <Banner tone="ok" title="Trail deleted">
          {deleted}
        </Banner>
      ) : null}
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card className="flex flex-col p-0">
          <CardHeader
            className="mb-0 px-4 pt-3.5 pb-3"
            title={selected ? `Trail · ${selected.session.device.label}` : 'Trail'}
            description={
              selected?.firstPointAt && selected.lastPointAt
                ? `${formatDate(selected.firstPointAt)}, ${formatTime(selected.firstPointAt)} – ${formatTime(selected.lastPointAt)} (Africa/Accra). Each point shows its accuracy.`
                : 'Africa/Accra time.'
            }
          />
          {canLoad ? (
            <div className="grid gap-2 px-4 pb-3">
              <Segmented<Range>
                label="Time range"
                value={range}
                onValueChange={(v) => {
                  setRange(v);
                  setRangeSpan(
                    v === 'hour'
                      ? { from: new Date(Date.now() - 3_600_000).toISOString() }
                      : v === 'today'
                        ? { from: startOfTodayIso() }
                        : {},
                  );
                  setRows(PAGE_ROWS);
                }}
                options={[
                  { value: 'all', label: 'Whole session' },
                  { value: 'hour', label: 'Last hour' },
                  { value: 'today', label: 'Today' },
                  { value: 'custom', label: 'Custom' },
                ]}
              />
              {range === 'custom' ? (
                <form
                  className="flex flex-wrap items-end gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    setApplied({
                      ...(customFrom ? { from: new Date(`${customFrom}Z`).toISOString() } : {}),
                      ...(customTo ? { to: new Date(`${customTo}Z`).toISOString() } : {}),
                    });
                  }}
                >
                  <Field label="From">
                    <Input
                      type="datetime-local"
                      value={customFrom}
                      onChange={(e) => {
                        setCustomFrom(e.target.value);
                      }}
                    />
                  </Field>
                  <Field label="To">
                    <Input
                      type="datetime-local"
                      value={customTo}
                      onChange={(e) => {
                        setCustomTo(e.target.value);
                      }}
                    />
                  </Field>
                  <Button type="submit">Apply</Button>
                </form>
              ) : null}
              <p className="text-xs text-muted">
                Only the last 7 days can be shown. Older points are deleted automatically.
              </p>
            </div>
          ) : null}
          {trails.isError ? (
            <PanelError
              className="m-3"
              error={trails.error}
              title="Couldn't load your sessions."
              onRetry={() => void trails.refetch()}
            />
          ) : list.length === 0 && trails.isSuccess ? (
            <EmptyState
              icon={History}
              title="No sessions in the last 7 days"
              actions={
                <Link href="/live/share" className={buttonVariants()}>
                  <Share2 aria-hidden="true" />
                  Share my location
                </Link>
              }
            >
              When you share with &ldquo;Live plus history&rdquo;, the trail appears here for 7
              days.
            </EmptyState>
          ) : (
            mapBody
          )}
        </Card>
        <div className="grid gap-3">
          <Card>
            <CardHeader title="Session" description="Your sessions in the last 7 days." />
            {trails.isPending ? (
              <Skeleton className="h-10" />
            ) : list.length > 0 && selected ? (
              <>
                <Field label="Session">
                  <Select
                    value={selected.session.id}
                    onChange={(e) => {
                      setSelectedId(e.target.value);
                      setRange('all');
                      setRows(PAGE_ROWS);
                    }}
                  >
                    {list.map((t) => (
                      <option key={t.session.id} value={t.session.id}>
                        {sessionLabel(t)}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Inset className="mt-3">
                  <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-sm">
                    <dt className="text-muted">Viewer</dt>
                    <dd className="text-right font-semibold">{otherName(selected.session)}</dd>
                    <dt className="text-muted">Scope</dt>
                    <dd className="text-right font-semibold">
                      {scopeLabel(selected.session.historyEnabled)}
                    </dd>
                    <dt className="text-muted">Points</dt>
                    <dd className="text-right font-semibold">{selected.pointCount}</dd>
                    <dt className="text-muted">Kept until</dt>
                    <dd className="text-right font-semibold">
                      {selected.keptUntil ? formatDateTime(selected.keptUntil) : '—'}
                    </dd>
                  </dl>
                </Inset>
                {selected.session.historyEnabled && !active ? (
                  <p className="mt-2 text-xs text-muted">
                    {otherName(selected.session)} could see this trail only while the session was
                    active. Now only you can.
                  </p>
                ) : null}
                {selected.pointCount > 0 ? (
                  <Button
                    size="sm"
                    variant="danger-outline"
                    className="mt-3"
                    disabled={active}
                    onClick={() => {
                      setConfirm(true);
                    }}
                  >
                    <Trash2 aria-hidden="true" />
                    Delete this trail
                  </Button>
                ) : null}
                {active && selected.pointCount > 0 ? (
                  <p className="mt-1 text-xs text-muted">
                    Stop the session before deleting its trail.
                  </p>
                ) : null}
              </>
            ) : null}
          </Card>
          {canLoad && all.length > 0 ? (
            <Card>
              <CardHeader
                title="Points"
                description={`Newest first · ${String(Math.min(rows, newest.length))} of ${String(newest.length)}`}
              />
              <Table caption="Trail points, newest first">
                <THead>
                  <Tr>
                    <Th>Time</Th>
                    <Th>Accuracy</Th>
                    <Th>Since previous</Th>
                  </Tr>
                </THead>
                <TBody>
                  {newest.slice(0, rows).map((p, i) => (
                    <Tr key={`${p.capturedAt}-${String(i)}`}>
                      <Td className="tabular-nums">{formatTime(p.capturedAt)}</Td>
                      <Td className="tabular-nums">±{Math.round(p.accuracyM)} m</Td>
                      <Td className="text-muted tabular-nums">{gap(p, newest[i + 1])}</Td>
                    </Tr>
                  ))}
                </TBody>
              </Table>
              {rows < newest.length ? (
                <Button
                  size="sm"
                  className="mt-2"
                  onClick={() => {
                    setRows((r) => r + PAGE_ROWS);
                  }}
                >
                  Show {Math.min(PAGE_ROWS, newest.length - rows)} more
                </Button>
              ) : null}
              <p className="mt-2 text-xs text-muted">
                Points are listed by time only. Exact coordinates aren&apos;t shown or exported
                here.
              </p>
            </Card>
          ) : null}
        </div>
      </div>
      {selected ? (
        <Dialog open={confirm} onOpenChange={setConfirm}>
          <DialogContent
            title="Delete this trail?"
            description={`All ${String(selected.pointCount)} points from ${sessionLabel(selected)} will be permanently deleted. This can't be undone. The sharing session itself is already over.`}
            footer={
              <>
                <DialogClose asChild>
                  <Button>Cancel</Button>
                </DialogClose>
                <Button
                  variant="danger"
                  disabled={remove.isPending}
                  onClick={() => {
                    remove.mutate(selected.session.id);
                  }}
                >
                  Delete trail
                </Button>
              </>
            }
          >
            {remove.isError ? (
              <PanelError error={remove.error} title="Couldn't delete the trail." />
            ) : null}
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}
