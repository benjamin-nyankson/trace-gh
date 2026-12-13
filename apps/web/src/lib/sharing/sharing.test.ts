import { SHARING_SOCKET } from '@tracegh/constants';
import type { LocationPointInput } from '@tracegh/validators';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPointUploader } from './point-uploader';
import {
  createPositionSharer,
  type GeolocationLike,
  type SharerState,
  type UploadOutcome,
} from './position-sharer';
import { createSharingStream, type StreamSocket } from './sharing-stream';

const T0 = Date.parse('2026-12-13T12:00:00.000Z');

class FakeGeolocation implements GeolocationLike {
  success: ((p: GeolocationPosition) => void) | null = null;
  error: ((e: GeolocationPositionError) => void) | null = null;
  cleared: number[] = [];
  options: PositionOptions | undefined;

  watchPosition(
    success: (p: GeolocationPosition) => void,
    error: (e: GeolocationPositionError) => void,
    options?: PositionOptions,
  ): number {
    this.success = success;
    this.error = error;
    this.options = options;
    return 7;
  }

  clearWatch(id: number): void {
    this.cleared.push(id);
  }

  fix(ageMs = 0, accuracy = 15): void {
    this.success?.({
      timestamp: Date.now() - ageMs,
      coords: { latitude: 5.6037, longitude: -0.187, accuracy },
    } as GeolocationPosition);
  }

  fail(code: number): void {
    this.error?.({ code, message: 'x' } as GeolocationPositionError);
  }
}

describe('createPositionSharer', () => {
  let geo: FakeGeolocation;
  let uploads: LocationPointInput[];
  let outcome: UploadOutcome;
  let states: SharerState[];

  function sharer(): ReturnType<typeof createPositionSharer> {
    let id = 0;
    return createPositionSharer({
      geolocation: geo,
      upload: (point) => {
        uploads.push(point);
        return Promise.resolve(outcome);
      },
      onState: (s) => states.push(s),
      newEventId: () => `evt-${String((id += 1))}`,
    });
  }

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(T0);
    geo = new FakeGeolocation();
    uploads = [];
    outcome = 'ok';
    states = [];
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('asks the browser only after start, then uploads the first fix', async () => {
    const s = sharer();
    expect(geo.success).toBeNull();
    s.start();
    expect(states).toEqual(['requesting']);
    expect(geo.options).toMatchObject({ enableHighAccuracy: true });
    geo.fix();
    await vi.advanceTimersByTimeAsync(0);
    expect(states).toContain('sharing');
    expect(uploads).toHaveLength(1);
    expect(uploads[0]).toMatchObject({ latitude: 5.6037, accuracyM: 15, clientEventId: 'evt-1' });
  });

  it('throttles uploads to one per interval and sends only the newest fix', async () => {
    const s = sharer();
    s.start();
    geo.fix();
    await vi.advanceTimersByTimeAsync(0);
    for (let i = 0; i < 5; i += 1) {
      await vi.advanceTimersByTimeAsync(1000);
      geo.fix();
    }
    expect(uploads).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(5000);
    expect(uploads).toHaveLength(2);
    expect(Date.parse(uploads[1]?.capturedAt ?? '')).toBe(T0 + 5000);
  });

  it('never sends stale or imprecise fixes', async () => {
    const s = sharer();
    s.start();
    geo.fix(5 * 60_000);
    await vi.advanceTimersByTimeAsync(0);
    geo.fix(0, 50_000);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(uploads).toHaveLength(0);
  });

  it('stops and clears the watch when permission is denied (no fallback)', () => {
    const s = sharer();
    s.start();
    geo.fail(1);
    expect(s.state).toBe('denied');
    expect(geo.cleared).toEqual([7]);
  });

  it('keeps watching through temporary unavailability', () => {
    const s = sharer();
    s.start();
    geo.fail(3);
    expect(s.state).toBe('waiting');
    expect(geo.cleared).toEqual([]);
  });

  it('stops when the API says the session ended, and on stop()', async () => {
    const s = sharer();
    outcome = 'ended';
    s.start();
    geo.fix();
    await vi.advanceTimersByTimeAsync(0);
    expect(s.state).toBe('stopped');
    expect(geo.cleared).toEqual([7]);

    const t = sharer();
    t.start();
    t.stop();
    t.stop();
    geo.fix();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(uploads).toHaveLength(1);
  });

  it('reports unsupported browsers without throwing', () => {
    const s = createPositionSharer({ geolocation: undefined, upload: () => Promise.resolve('ok') });
    s.start();
    expect(s.state).toBe('unsupported');
  });
});

describe('createPointUploader', () => {
  const point: LocationPointInput = {
    latitude: 5.6,
    longitude: -0.19,
    accuracyM: 10,
    capturedAt: new Date(T0).toISOString(),
    clientEventId: 'e1',
  };

  function respond(status: number): typeof fetch {
    return vi.fn(() => Promise.resolve(new Response('{}', { status })));
  }

  it('posts same-origin with the CSRF header and no caching', async () => {
    const fetchMock = respond(200);
    const upload = createPointUploader({
      sessionId: 's-1',
      csrfToken: () => 'tok',
      fetch: fetchMock,
    });
    expect(await upload(point)).toBe('ok');
    const [url, init] = (fetchMock as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [
      string,
      RequestInit,
    ];
    expect(url).toBe('/api/v1/sessions/s-1/points');
    expect(init).toMatchObject({ method: 'POST', credentials: 'same-origin', cache: 'no-store' });
    expect((init.headers as Record<string, string>)['x-csrf-token']).toBe('tok');
  });

  it('maps API answers to continue, retry or stop', async () => {
    const outcomes: Record<number, UploadOutcome> = {
      409: 'ended',
      403: 'ended',
      404: 'ended',
      422: 'ok',
      429: 'retry',
      503: 'retry',
      401: 'retry',
    };
    for (const [status, expected] of Object.entries(outcomes)) {
      const upload = createPointUploader({
        sessionId: 's',
        csrfToken: () => '',
        fetch: respond(Number(status)),
      });
      expect(await upload(point)).toBe(expected);
    }
    const offline = createPointUploader({
      sessionId: 's',
      csrfToken: () => '',
      fetch: () => Promise.reject(new TypeError('offline')),
    });
    expect(await offline(point)).toBe('retry');
  });
});

class FakeSocket implements StreamSocket {
  connected = false;
  listeners = new Map<string, ((...args: never[]) => void)[]>();
  emitted: [string, unknown][] = [];
  acks: unknown[] = [];

  on(event: string, listener: (...args: never[]) => void): this {
    this.listeners.set(event, [...(this.listeners.get(event) ?? []), listener]);
    return this;
  }

  fire(event: string, payload?: unknown): void {
    for (const l of this.listeners.get(event) ?? []) {
      (l as (p: unknown) => void)(payload);
    }
  }

  emit(event: string, payload: unknown): this {
    this.emitted.push([event, payload]);
    return this;
  }

  timeout(): { emitWithAck(event: string, payload: unknown): Promise<unknown> } {
    return {
      emitWithAck: (event, payload) => {
        this.emitted.push([event, payload]);
        return Promise.resolve(this.acks.shift());
      },
    };
  }

  connect(): this {
    this.connected = true;
    this.fire('connect');
    return this;
  }

  disconnect(): this {
    this.connected = false;
    return this;
  }
}

describe('createSharingStream', () => {
  const latest = {
    latitude: 5.6,
    longitude: -0.19,
    accuracyM: 12,
    capturedAt: new Date(T0).toISOString(),
    receivedAt: new Date(T0).toISOString(),
  };

  function setup(): {
    socket: FakeSocket;
    stream: ReturnType<typeof createSharingStream>;
    calls: { snapshots: unknown[]; locations: unknown[]; ended: unknown[]; states: unknown[] };
  } {
    const socket = new FakeSocket();
    const calls = {
      snapshots: [] as unknown[],
      locations: [] as unknown[],
      ended: [] as unknown[],
      states: [] as unknown[],
    };
    const stream = createSharingStream(
      {
        onSnapshot: (id, point, stale) => calls.snapshots.push({ id, point, stale }),
        onLocation: (e) => calls.locations.push(e),
        onEnded: (id, reason) => calls.ended.push({ id, reason }),
        onConnection: (s) => calls.states.push(s),
      },
      socket,
    );
    return { socket, stream, calls };
  }

  it('connects on first follow and subscribes, delivering the authorised snapshot', async () => {
    const { socket, stream, calls } = setup();
    socket.acks.push({ ok: true, status: 'ACTIVE', latest, stale: false });
    await stream.follow('s-1');
    await vi.waitFor(() => {
      expect(calls.snapshots).toEqual([{ id: 's-1', point: latest, stale: false }]);
    });
    expect(socket.emitted[0]).toEqual([SHARING_SOCKET.events.subscribe, { sessionId: 's-1' }]);
  });

  it('re-subscribes freshly after a reconnect', async () => {
    const { socket, stream, calls } = setup();
    socket.acks.push({ ok: true, status: 'ACTIVE', latest: null, stale: false });
    await stream.follow('s-1');
    socket.fire('disconnect');
    expect(calls.states).toContain('reconnecting');
    socket.acks.push({ ok: true, status: 'ACTIVE', latest, stale: true });
    socket.fire('connect');
    await vi.waitFor(() => {
      expect(calls.snapshots).toHaveLength(2);
    });
    expect(socket.emitted.filter(([e]) => e === SHARING_SOCKET.events.subscribe)).toHaveLength(2);
  });

  it('clears a session on session:ended or a refused subscription', async () => {
    const { socket, stream, calls } = setup();
    socket.acks.push({ ok: true, status: 'ACTIVE', latest: null, stale: false });
    await stream.follow('s-1');
    socket.fire(SHARING_SOCKET.events.ended, { sessionId: 's-1', reason: 'OWNER_STOPPED' });
    socket.fire(SHARING_SOCKET.events.location, { sessionId: 's-1', ...latest });
    expect(calls.ended).toEqual([{ id: 's-1', reason: 'OWNER_STOPPED' }]);
    expect(calls.locations).toHaveLength(0);

    socket.acks.push({ ok: false, code: 'SESSION_NOT_ACTIVE' });
    await stream.follow('s-2');
    expect(calls.ended).toContainEqual({ id: 's-2', reason: 'SESSION_NOT_ACTIVE' });
  });

  it('ignores events for sessions it does not follow and reports sign-out', async () => {
    const { socket, stream, calls } = setup();
    socket.acks.push({ ok: true, status: 'ACTIVE', latest: null, stale: false });
    await stream.follow('s-1');
    socket.fire(SHARING_SOCKET.events.location, { sessionId: 'other', ...latest });
    expect(calls.locations).toHaveLength(0);
    socket.fire('connect_error', new Error('UNAUTHENTICATED'));
    expect(calls.states).toContain('signed-out');
    stream.close();
    expect(socket.connected).toBe(false);
  });
});
