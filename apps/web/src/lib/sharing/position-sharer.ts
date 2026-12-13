/**
 * Browser location sharing for an ACTIVE session the user explicitly started.
 *
 * - Uses watchPosition only while the page is open; there is no background tracking and no
 *   service worker involvement. clearWatch runs on stop, permission denial, session end,
 *   sign-out and unmount (callers must call stop()).
 * - Uploads are throttled (default 10 s) and each fix is checked with the same rules as the
 *   API, so stale, future-dated and imprecise fixes are never sent.
 * - Permission denial stops sharing; there is no fallback collection of any kind.
 */
import { PROPOSED_SHARING_DEFAULTS } from '@tracegh/constants';
import { assessLocationFix, type LocationPointInput } from '@tracegh/validators';

/** The subset of the Geolocation API used here (injectable for tests). */
export interface GeolocationLike {
  watchPosition(
    success: (position: GeolocationPosition) => void,
    error: (error: GeolocationPositionError) => void,
    options?: PositionOptions,
  ): number;
  clearWatch(watchId: number): void;
}

/** What the caller's upload function reports back. */
export type UploadOutcome =
  /** Stored, duplicate or out-of-order: keep going. */
  | 'ok'
  /** Rate limited or network trouble: keep going, try the next fix. */
  | 'retry'
  /** Session ended, device revoked or not allowed: stop sharing now. */
  | 'ended';

export type SharerState =
  | 'idle'
  /** Waiting for the browser permission prompt or the first fix. */
  | 'requesting'
  | 'sharing'
  /** Position temporarily unavailable (no signal, timeout); still watching. */
  | 'waiting'
  | 'denied'
  | 'unsupported'
  | 'stopped';

export interface PositionSharerOptions {
  geolocation: GeolocationLike | undefined;
  upload: (point: LocationPointInput) => Promise<UploadOutcome>;
  onState?: (state: SharerState) => void;
  intervalMs?: number;
  now?: () => Date;
  newEventId?: () => string;
}

export interface PositionSharer {
  start(): void;
  stop(): void;
  readonly state: SharerState;
}

const PERMISSION_DENIED = 1;

export function createPositionSharer(options: PositionSharerOptions): PositionSharer {
  const intervalMs =
    options.intervalMs ?? PROPOSED_SHARING_DEFAULTS.clientUploadIntervalSeconds * 1000;
  const now = options.now ?? (() => new Date());
  const newEventId = options.newEventId ?? (() => crypto.randomUUID());

  let state: SharerState = 'idle';
  let watchId: number | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let inFlight = false;
  let lastUploadAt = Number.NEGATIVE_INFINITY;
  let pending: GeolocationPosition | null = null;

  function setState(next: SharerState): void {
    if (state !== next) {
      state = next;
      options.onState?.(next);
    }
  }

  function clearTimer(): void {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  }

  function halt(final: SharerState): void {
    if (watchId !== null) {
      options.geolocation?.clearWatch(watchId);
      watchId = null;
    }
    clearTimer();
    pending = null;
    setState(final);
  }

  function isRunning(): boolean {
    return watchId !== null;
  }

  async function send(position: GeolocationPosition): Promise<void> {
    const capturedAt = new Date(position.timestamp);
    const accuracyM = position.coords.accuracy;
    if (assessLocationFix({ capturedAt, accuracyM }, now()) !== null) {
      return; // never send a fix the API would reject (stale, future, imprecise)
    }
    inFlight = true;
    lastUploadAt = now().getTime();
    try {
      const outcome = await options.upload({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracyM,
        capturedAt: capturedAt.toISOString(),
        clientEventId: newEventId(),
      });
      if (outcome === 'ended') {
        halt('stopped');
      }
    } catch {
      // Network failure: keep watching; the next fix is tried after the interval.
    } finally {
      inFlight = false;
    }
    if (isRunning() && pending) {
      schedule();
    }
  }

  function schedule(): void {
    if (timer !== null || inFlight) {
      return;
    }
    const wait = Math.max(0, lastUploadAt + intervalMs - now().getTime());
    timer = setTimeout(() => {
      timer = null;
      const next = pending;
      pending = null;
      if (next && isRunning()) {
        void send(next);
      }
    }, wait);
  }

  function onPosition(position: GeolocationPosition): void {
    if (!isRunning()) {
      return;
    }
    setState('sharing');
    pending = position; // only the newest fix matters
    schedule();
  }

  function onError(error: GeolocationPositionError): void {
    if (!isRunning()) {
      return;
    }
    if (error.code === PERMISSION_DENIED) {
      halt('denied');
      return;
    }
    setState('waiting');
  }

  return {
    get state() {
      return state;
    },
    start() {
      if (isRunning()) {
        return;
      }
      if (!options.geolocation) {
        setState('unsupported');
        return;
      }
      setState('requesting');
      watchId = options.geolocation.watchPosition(onPosition, onError, {
        enableHighAccuracy: true,
        maximumAge: intervalMs,
        timeout: 30_000,
      });
    },
    stop() {
      halt('stopped');
    },
  };
}
