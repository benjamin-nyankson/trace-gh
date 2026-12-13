'use client';

import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import type {
  DeviceDto,
  NotificationDto,
  NotificationPageMeta,
  SharingSessionDto,
} from '@tracegh/types';
import { api, apiData } from '@/lib/api/client';
import { keys } from '@/lib/api/keys';

export function useSessions(enabled = true): UseQueryResult<SharingSessionDto[]> {
  return useQuery({
    queryKey: keys.sharing(),
    queryFn: () => apiData<SharingSessionDto[]>('/sessions'),
    enabled,
    // Sessions change on the other person's side (accept, stop): check every 20 s while open.
    refetchInterval: 20_000,
  });
}

export function useDevices(enabled = true): UseQueryResult<DeviceDto[]> {
  return useQuery({
    queryKey: keys.devices(),
    queryFn: () => apiData<DeviceDto[]>('/devices'),
    enabled,
  });
}

/** Unread notification count for the header bell (the list itself loads on its own page). */
export function useUnreadCount(enabled = true): number {
  const query = useQuery({
    queryKey: keys.unread(),
    queryFn: () =>
      api<NotificationDto[], NotificationPageMeta>('/notifications', {
        query: { limit: 1, unreadOnly: true },
      }),
    enabled,
    refetchInterval: 60_000,
    select: (r) => r.meta?.unreadCount ?? 0,
  });
  return query.data ?? 0;
}
