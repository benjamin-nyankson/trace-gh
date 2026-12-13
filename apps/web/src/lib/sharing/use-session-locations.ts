'use client';

import { useQueries } from '@tanstack/react-query';
import type { SessionLocationDto, SharingSessionDto } from '@tracegh/types';
import { apiData } from '@/lib/api/client';
import { keys } from '@/lib/api/keys';
import type { MapPoint } from '@/lib/map/style';

export interface SessionLocation {
  session: SharingSessionDto;
  location: SessionLocationDto | undefined;
}

/**
 * Latest authorised point for each active session the caller takes part in. The API returns a
 * point only while the session is active and the caller is its owner or accepted viewer.
 */
export function useSessionLocations(
  sessions: readonly SharingSessionDto[],
  refetchMs = 20_000,
): { items: SessionLocation[]; points: MapPoint[]; loading: boolean } {
  const active = sessions.filter((s) => s.status === 'ACTIVE');
  const results = useQueries({
    queries: active.map((s) => ({
      queryKey: [...keys.sharingSession(s.id), 'location'],
      queryFn: () => apiData<SessionLocationDto>(`/sessions/${encodeURIComponent(s.id)}/location`),
      refetchInterval: refetchMs,
    })),
  });
  const items = active.map((session, i) => ({ session, location: results[i]?.data }));
  const points: MapPoint[] = items.flatMap(({ session, location }) =>
    location?.point
      ? [
          {
            id: session.id,
            longitude: location.point.longitude,
            latitude: location.point.latitude,
            accuracyM: location.point.accuracyM,
            stale: location.stale,
            kind: session.role === 'OWNER' ? ('mine' as const) : ('shared' as const),
          },
        ]
      : [],
  );
  return { items, points, loading: results.some((r) => r.isLoading) };
}
