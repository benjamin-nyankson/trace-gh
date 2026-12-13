'use client';

import { useQueryClient } from '@tanstack/react-query';
import type { SessionLocationDto, SharingSessionDto } from '@tracegh/types';
import { useEffect, useRef, useState } from 'react';
import { keys } from '@/lib/api/keys';
import { createSharingStream, type ConnectionState, type SharingStream } from './sharing-stream';

const STALE_AFTER_SECONDS = 120;

/**
 * Follows the caller's active sessions over the socket and writes each authorised point into
 * the same query cache the location polling uses, so the map updates within a second. Ended
 * sessions are cleared from the cache at once.
 */
export function useLiveLocations(sessions: readonly SharingSessionDto[]): ConnectionState | null {
  const queryClient = useQueryClient();
  const streamRef = useRef<SharingStream | null>(null);
  const [connection, setConnection] = useState<ConnectionState | null>(null);
  const activeIds = sessions
    .filter((s) => s.status === 'ACTIVE')
    .map((s) => s.id)
    .sort()
    .join(',');

  useEffect(() => {
    const locationKey = (id: string): readonly unknown[] => [
      ...keys.sharingSession(id),
      'location',
    ];
    const write = (sessionId: string, update: Partial<SessionLocationDto>): void => {
      queryClient.setQueryData<SessionLocationDto>(locationKey(sessionId), (old) => ({
        sessionId,
        status: old?.status ?? 'ACTIVE',
        point: old?.point ?? null,
        stale: old?.stale ?? false,
        staleAfterSeconds: old?.staleAfterSeconds ?? STALE_AFTER_SECONDS,
        ...update,
      }));
    };
    const stream = createSharingStream({
      onSnapshot: (sessionId, latest, stale) => {
        write(sessionId, { point: latest, stale });
      },
      onLocation: ({ sessionId, ...point }) => {
        write(sessionId, { point, stale: false });
      },
      onStatus: () => {
        void queryClient.invalidateQueries({ queryKey: keys.sharing() });
      },
      onEnded: (sessionId) => {
        queryClient.removeQueries({ queryKey: locationKey(sessionId) });
        void queryClient.invalidateQueries({ queryKey: keys.sharing() });
      },
      onConnection: setConnection,
    });
    streamRef.current = stream;
    return () => {
      stream.close();
      streamRef.current = null;
    };
  }, [queryClient]);

  useEffect(() => {
    const stream = streamRef.current;
    if (!stream) return undefined;
    const ids = activeIds ? activeIds.split(',') : [];
    for (const id of ids) void stream.follow(id);
    return () => {
      for (const id of ids) stream.unfollow(id);
    };
  }, [activeIds]);

  return connection;
}
