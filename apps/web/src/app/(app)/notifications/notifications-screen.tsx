'use client';

import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { NotificationDto, NotificationPageMeta } from '@tracegh/types';
import { Bell, CheckCheck, EyeOff, MapPinOff, MessageSquareWarning } from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { NotificationLine } from '@/components/notifications/notification-line';
import { PageHeader } from '@/components/shell/page-header';
import { PanelError } from '@/components/states/error-state';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Segmented } from '@/components/ui/segmented';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/lib/api/client';
import { keys } from '@/lib/api/keys';
import { dayHeading } from '@/lib/format';

type Filter = 'all' | 'unread';
const PAGE = 20;

/** Approved screen 17. */
export function NotificationsScreen(): ReactNode {
  const [filter, setFilter] = useState<Filter>('all');
  const queryClient = useQueryClient();
  const list = useInfiniteQuery({
    queryKey: keys.notifications(filter),
    queryFn: ({ pageParam, signal }) =>
      api<NotificationDto[], NotificationPageMeta>('/notifications', {
        query: { limit: PAGE, unreadOnly: filter === 'unread', cursor: pageParam },
        signal,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.meta?.nextCursor ?? undefined,
  });
  const items = list.data?.pages.flatMap((p) => p.data) ?? [];
  const unread = list.data?.pages[0]?.meta?.unreadCount ?? 0;

  const refresh = (): void => {
    void queryClient.invalidateQueries({ queryKey: ['private', 'notifications'] });
    void queryClient.invalidateQueries({ queryKey: keys.dashboard() });
  };
  const markAll = useMutation({
    mutationFn: () => api('/notifications/read-all', { method: 'POST' }),
    onSuccess: refresh,
  });
  const markOne = useMutation({
    mutationFn: (id: string) =>
      api(`/notifications/${encodeURIComponent(id)}/read`, { method: 'POST' }),
    onSuccess: refresh,
  });

  const groups: { day: string; items: NotificationDto[] }[] = [];
  for (const n of items) {
    const day = dayHeading(n.createdAt);
    const last = groups.at(-1);
    if (last?.day === day) last.items.push(n);
    else groups.push({ day, items: [n] });
  }

  return (
    <div className="grid gap-4">
      <PageHeader
        title="Notifications"
        description="Updates about your reports, shares and account. Notifications never include a location."
      />
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Segmented<Filter>
              label="Show"
              value={filter}
              onValueChange={setFilter}
              options={[
                { value: 'all', label: 'All' },
                {
                  value: 'unread',
                  label: (
                    <>
                      Unread
                      {unread > 0 ? (
                        <span className="ml-1.5 rounded-full bg-inset px-1.5 text-xs text-accent-fg tabular-nums">
                          {unread}
                        </span>
                      ) : null}
                    </>
                  ),
                },
              ]}
            />
            <Button
              size="sm"
              className="ml-auto"
              disabled={unread === 0 || markAll.isPending}
              onClick={() => {
                markAll.mutate();
              }}
            >
              <CheckCheck aria-hidden="true" /> Mark all as read
            </Button>
          </div>
          {markAll.isError ? (
            <PanelError error={markAll.error} title="Couldn't mark notifications as read." />
          ) : null}
          {list.isPending ? (
            <div className="grid gap-2" aria-busy="true" aria-label="Loading notifications">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-20" />
              ))}
            </div>
          ) : list.isError ? (
            <PanelError
              error={list.error}
              title="Couldn't load notifications."
              onRetry={() => void list.refetch()}
            />
          ) : items.length === 0 ? (
            filter === 'unread' ? (
              <EmptyState icon={CheckCheck} title="All caught up">
                You have no unread notifications.
              </EmptyState>
            ) : (
              <EmptyState icon={Bell} title="No notifications yet">
                You&apos;ll hear here when a report is reviewed, someone invites you to see their
                location, a share ends, or your account is signed in somewhere new.
              </EmptyState>
            )
          ) : (
            <div className="grid gap-4" aria-label="Notification list" role="region">
              {groups.map((g) => (
                <section key={g.day} className="grid gap-2">
                  <h2 className="text-xs font-semibold tracking-[0.06em] text-muted uppercase">
                    {g.day}
                  </h2>
                  <ul className="grid gap-2">
                    {g.items.map((n) => (
                      <NotificationLine
                        key={n.id}
                        notification={n}
                        onOpen={(id) => {
                          if (n.readAt === null) markOne.mutate(id);
                        }}
                      />
                    ))}
                  </ul>
                </section>
              ))}
              <footer className="flex flex-wrap items-center gap-3 border-t border-border pt-3 text-sm text-muted">
                <span>Notifications are kept for 30 days.</span>
                {list.hasNextPage ? (
                  <Button
                    size="sm"
                    className="ml-auto"
                    disabled={list.isFetchingNextPage}
                    onClick={() => void list.fetchNextPage()}
                  >
                    {list.isFetchingNextPage ? 'Loading…' : 'Load older'}
                  </Button>
                ) : null}
              </footer>
            </div>
          )}
        </Card>
        <div className="grid gap-3">
          <Card>
            <CardHeader title="What you're notified about" />
            <ul className="grid list-disc gap-1.5 pl-5 text-sm">
              <li>A report or dispute you sent was reviewed</li>
              <li>Someone invites you to see their location</li>
              <li>A share you&apos;re part of starts or ends</li>
              <li>A new sign-in to your account</li>
            </ul>
            <Link
              href="/settings#notifications"
              className="mt-3 inline-block text-sm font-semibold text-accent-fg underline-offset-2 hover:underline"
            >
              Notification settings
            </Link>
          </Card>
          <Card>
            <CardHeader title="Privacy" />
            <ul className="grid gap-3 text-sm">
              <PrivacyPoint icon={MapPinOff} title="No locations, ever">
                Notifications never contain coordinates, addresses or places, including on your lock
                screen.
              </PrivacyPoint>
              <PrivacyPoint icon={EyeOff} title="No location from sign-ins">
                New sign-ins show the browser and system only. We don&apos;t guess where you are
                from your IP address.
              </PrivacyPoint>
              <PrivacyPoint icon={MessageSquareWarning} title="Real invitations are only here">
                TraceGH never sends share invitations by SMS. A text with a TraceGH link is fake.
              </PrivacyPoint>
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}

function PrivacyPoint({
  icon: Icon,
  title,
  children,
}: {
  icon: typeof Bell;
  title: string;
  children: ReactNode;
}): ReactNode {
  return (
    <li className="flex gap-2.5">
      <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary-fg" />
      <span>
        <b className="block font-semibold">{title}</b>
        <span className="text-muted">{children}</span>
      </span>
    </li>
  );
}
