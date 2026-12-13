/**
 * Viewer-side live stream for sessions the user may see. Mirrors the API rules:
 * - every (re)connection is a fresh, cookie-authenticated handshake, followed by a fresh
 *   `session:subscribe` per session (the ack carries the authorised snapshot);
 * - `session:ended` or a refused subscription removes the session and tells the caller to
 *   clear it from the screen;
 * - nothing is cached or persisted here.
 */
import { SHARING_SOCKET, type ErrorCode } from '@tracegh/constants';
import type {
  LocationPointDto,
  SessionEndedEvent,
  SessionLocationEvent,
  SessionStatusEvent,
  SessionSubscribeAck,
} from '@tracegh/types';
import { io } from 'socket.io-client';

/** The subset of a Socket.IO client socket used here (injectable for tests). */
export interface StreamSocket {
  readonly connected: boolean;
  on(event: string, listener: (...args: never[]) => void): unknown;
  emit(event: string, payload: unknown): unknown;
  timeout(ms: number): { emitWithAck(event: string, payload: unknown): Promise<unknown> };
  connect(): unknown;
  disconnect(): unknown;
}

export type ConnectionState = 'connecting' | 'connected' | 'reconnecting' | 'signed-out';

export interface SharingStreamHandlers {
  onSnapshot(sessionId: string, latest: LocationPointDto | null, stale: boolean): void;
  onLocation(event: SessionLocationEvent): void;
  onStatus?(event: SessionStatusEvent): void;
  /** The session ended or access was refused: clear it from the UI now. */
  onEnded(sessionId: string, reason: SessionEndedEvent['reason'] | ErrorCode): void;
  onConnection?(state: ConnectionState): void;
}

export interface SharingStream {
  follow(sessionId: string): Promise<void>;
  unfollow(sessionId: string): void;
  close(): void;
}

export function createDefaultSocket(url = ''): StreamSocket {
  return io(`${url}${SHARING_SOCKET.namespace}`, {
    path: SHARING_SOCKET.path,
    addTrailingSlash: false,
    withCredentials: true,
    autoConnect: false,
    reconnectionDelayMax: 10_000,
  });
}

export function createSharingStream(
  handlers: SharingStreamHandlers,
  socket: StreamSocket = createDefaultSocket(),
): SharingStream {
  const followed = new Set<string>();
  let closed = false;

  async function subscribe(sessionId: string): Promise<void> {
    let ack: SessionSubscribeAck;
    try {
      ack = (await socket
        .timeout(5000)
        .emitWithAck(SHARING_SOCKET.events.subscribe, { sessionId })) as SessionSubscribeAck;
    } catch {
      return; // timed out: the next reconnect re-subscribes
    }
    if (!followed.has(sessionId)) {
      return;
    }
    if (ack.ok) {
      handlers.onSnapshot(sessionId, ack.latest, ack.stale);
    } else if (ack.code !== 'RATE_LIMITED') {
      followed.delete(sessionId);
      handlers.onEnded(sessionId, ack.code);
    }
  }

  socket.on('connect', () => {
    handlers.onConnection?.('connected');
    for (const id of followed) {
      void subscribe(id);
    }
  });
  socket.on('disconnect', () => {
    if (!closed) {
      handlers.onConnection?.('reconnecting');
    }
  });
  socket.on('connect_error', (error: Error) => {
    handlers.onConnection?.(error.message === 'UNAUTHENTICATED' ? 'signed-out' : 'reconnecting');
  });
  socket.on(SHARING_SOCKET.events.location, (event: SessionLocationEvent) => {
    if (followed.has(event.sessionId)) {
      handlers.onLocation(event);
    }
  });
  socket.on(SHARING_SOCKET.events.status, (event: SessionStatusEvent) => {
    if (followed.has(event.sessionId)) {
      handlers.onStatus?.(event);
    }
  });
  socket.on(SHARING_SOCKET.events.ended, (event: SessionEndedEvent) => {
    if (followed.delete(event.sessionId)) {
      handlers.onEnded(event.sessionId, event.reason);
    }
  });

  return {
    async follow(sessionId) {
      followed.add(sessionId);
      if (!socket.connected) {
        handlers.onConnection?.('connecting');
        socket.connect(); // subscribes on 'connect'
        return;
      }
      await subscribe(sessionId);
    },
    unfollow(sessionId) {
      if (followed.delete(sessionId)) {
        socket.emit(SHARING_SOCKET.events.unsubscribe, { sessionId });
      }
    },
    close() {
      closed = true;
      followed.clear();
      socket.disconnect();
    },
  };
}
