import { randomUUID } from 'node:crypto';
import { Inject, Logger } from '@nestjs/common';
import {
  type OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { ERROR_CODES, SHARING_SOCKET } from '@tracegh/constants';
import type {
  LocationPointDto,
  SessionEndedEvent,
  SessionStatusEvent,
  SessionSubscribeAck,
} from '@tracegh/types';
import type { Namespace, Socket } from 'socket.io';
import { cookieNames } from '../auth/cookies.js';
import { RefreshSessionService } from '../auth/refresh-session.service.js';
import { TokenService } from '../auth/token.service.js';
import { APP_CONFIG, type AppConfig } from '../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SessionsService } from './sessions.service.js';
import { type SharingEventSink, SharingEvents } from './sharing-events.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_ROOMS_PER_SOCKET = 20;
const MAX_SUBSCRIBES_PER_MINUTE = 30;

interface SocketAuth {
  userId: string;
  familyId: string;
  expiresAt: Date;
  subscribeTimes: number[];
}

function room(sessionId: string): string {
  return `session:${sessionId}`;
}

/** Minimal cookie header parser (no dependency): name=value pairs separated by `;`. */
export function parseCookieHeader(header: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  for (const raw of (header ?? '').split(';')) {
    const part = raw.trim();
    const eq = part.indexOf('=');
    const name = eq > 0 ? part.slice(0, eq).trim() : '';
    if (name === '') {
      continue;
    }
    try {
      result[name] = decodeURIComponent(part.slice(eq + 1).trim());
    } catch {
      // ignore malformed values
    }
  }
  return result;
}

function authOf(socket: Socket): SocketAuth | undefined {
  return (socket.data as { auth?: SocketAuth }).auth;
}

/**
 * `/sharing` namespace. The handshake is authenticated from the HttpOnly access cookie and
 * the Origin is checked against APP_ORIGIN. Each subscription is authorised against the
 * database, and every emit re-checks both the socket's sign-in and the session audience,
 * so revocation, expiry, logout and account suspension stop delivery immediately. Events
 * only go to a session's own room. Coordinates are never logged.
 */
@WebSocketGateway({ namespace: SHARING_SOCKET.namespace })
export class SharingGateway implements OnGatewayInit, SharingEventSink {
  private readonly logger = new Logger(SharingGateway.name);

  @WebSocketServer()
  private namespace!: Namespace;
  private initialised = false;

  constructor(
    private readonly sessions: SessionsService,
    private readonly tokens: TokenService,
    private readonly refreshSessions: RefreshSessionService,
    private readonly prisma: PrismaService,
    private readonly events: SharingEvents,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /** True once the Socket.IO namespace is initialised (admin system health). */
  get ready(): boolean {
    return this.initialised;
  }

  afterInit(namespace: Namespace): void {
    this.namespace = namespace;
    this.initialised = true;
    namespace.use((socket, next) => {
      this.authenticate(socket).then(
        (auth) => {
          if (!auth) {
            next(new Error(ERROR_CODES.UNAUTHENTICATED));
            return;
          }
          (socket.data as { auth?: SocketAuth }).auth = auth;
          next();
        },
        () => {
          next(new Error(ERROR_CODES.UNAUTHENTICATED));
        },
      );
    });
    this.events.attach(this);
  }

  private async authenticate(socket: Socket): Promise<SocketAuth | null> {
    if (socket.handshake.headers.origin !== this.config.APP_ORIGIN) {
      return null;
    }
    const cookies = parseCookieHeader(socket.handshake.headers.cookie);
    const token = cookies[cookieNames(this.config).access];
    const claims = token ? await this.tokens.verifyAccessWithExpiry(token) : null;
    if (!claims || !(await this.stillSignedIn(claims.userId, claims.familyId, claims.expiresAt))) {
      return null;
    }
    return { ...claims, subscribeTimes: [] };
  }

  private async stillSignedIn(userId: string, familyId: string, expiresAt: Date): Promise<boolean> {
    if (expiresAt <= new Date()) {
      return false;
    }
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { status: true },
    });
    return (
      user?.status === 'ACTIVE' && (await this.refreshSessions.isFamilyActive(userId, familyId))
    );
  }

  /**
   * Re-checks a connected socket's sign-in. A socket whose access token expired, or whose
   * sign-in was revoked, is disconnected; the client reconnects with a fresh cookie.
   */
  private async verifySocket(socket: Socket): Promise<SocketAuth | null> {
    const auth = authOf(socket);
    if (!auth || !(await this.stillSignedIn(auth.userId, auth.familyId, auth.expiresAt))) {
      socket.disconnect(true);
      return null;
    }
    return auth;
  }

  @SubscribeMessage(SHARING_SOCKET.events.subscribe)
  async onSubscribe(socket: Socket, body: unknown): Promise<SessionSubscribeAck> {
    const auth = await this.verifySocket(socket);
    if (!auth) {
      return { ok: false, code: ERROR_CODES.UNAUTHENTICATED };
    }
    const now = Date.now();
    auth.subscribeTimes = auth.subscribeTimes.filter((t) => now - t < 60_000);
    if (auth.subscribeTimes.length >= MAX_SUBSCRIBES_PER_MINUTE) {
      return { ok: false, code: ERROR_CODES.RATE_LIMITED };
    }
    auth.subscribeTimes.push(now);

    const sessionId = (body as { sessionId?: unknown } | null)?.sessionId;
    if (typeof sessionId !== 'string' || !UUID.test(sessionId)) {
      return { ok: false, code: ERROR_CODES.VALIDATION_FAILED };
    }
    const joined = [...socket.rooms].filter((r) => r.startsWith('session:'));
    if (!joined.includes(room(sessionId)) && joined.length >= MAX_ROOMS_PER_SOCKET) {
      return { ok: false, code: ERROR_CODES.RATE_LIMITED };
    }
    const result = await this.sessions.authorizeSubscription(auth.userId, sessionId, randomUUID());
    if (!result.ok) {
      await socket.leave(room(sessionId));
      return result;
    }
    await socket.join(room(sessionId));
    return result;
  }

  @SubscribeMessage(SHARING_SOCKET.events.unsubscribe)
  async onUnsubscribe(socket: Socket, body: unknown): Promise<{ ok: true }> {
    const sessionId = (body as { sessionId?: unknown } | null)?.sessionId;
    if (typeof sessionId === 'string' && UUID.test(sessionId)) {
      await socket.leave(room(sessionId));
    }
    return { ok: true };
  }

  // ---- SharingEventSink ----------------------------------------------------------------

  async location(sessionId: string, point: LocationPointDto): Promise<void> {
    const sockets = await this.namespace.in(room(sessionId)).fetchSockets();
    if (sockets.length === 0) {
      return;
    }
    const audience = await this.sessions.locationAudience(sessionId);
    for (const remote of sockets) {
      const socket = this.namespace.sockets.get(remote.id);
      if (!socket) {
        continue;
      }
      const auth = await this.verifySocket(socket);
      if (!auth) {
        continue;
      }
      if (!audience.has(auth.userId)) {
        await socket.leave(room(sessionId));
        continue;
      }
      socket.emit(SHARING_SOCKET.events.location, { sessionId, ...point });
    }
  }

  async ended(event: SessionEndedEvent): Promise<void> {
    // Tell the room, then empty it: nobody keeps membership of an ended session.
    this.namespace.to(room(event.sessionId)).emit(SHARING_SOCKET.events.ended, event);
    this.namespace.in(room(event.sessionId)).socketsLeave(room(event.sessionId));
    return Promise.resolve();
  }

  async status(event: SessionStatusEvent): Promise<void> {
    const sockets = await this.namespace.in(room(event.sessionId)).fetchSockets();
    if (sockets.length === 0) {
      return;
    }
    const audience = await this.sessions.statusAudience(event.sessionId);
    for (const remote of sockets) {
      const auth = (remote.data as { auth?: SocketAuth }).auth;
      if (auth && audience.has(auth.userId)) {
        remote.emit(SHARING_SOCKET.events.status, event);
      } else {
        remote.leave(room(event.sessionId));
      }
    }
  }

  /** Disconnects sockets whose sign-in expired or was revoked (run by the cleanup sweep). */
  async disconnectStale(): Promise<number> {
    let count = 0;
    for (const socket of this.namespace.sockets.values()) {
      if (!(await this.verifySocket(socket))) {
        count += 1;
      }
    }
    if (count > 0) {
      this.logger.log(`Disconnected ${String(count)} socket(s) with expired sign-ins`);
    }
    return count;
  }
}
