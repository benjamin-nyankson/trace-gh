import { Injectable } from '@nestjs/common';
import type { LocationPointDto, SessionEndedEvent, SessionStatusEvent } from '@tracegh/types';

/** Implemented by the Socket.IO gateway; every method re-checks authorization itself. */
export interface SharingEventSink {
  location(sessionId: string, point: LocationPointDto): Promise<void>;
  ended(event: SessionEndedEvent): Promise<void>;
  status(event: SessionStatusEvent): Promise<void>;
}

/**
 * Decouples REST services from the gateway (no circular dependency). Events are only ever
 * delivered to a session's own room; there is no global broadcast.
 */
@Injectable()
export class SharingEvents {
  private sink: SharingEventSink | null = null;

  attach(sink: SharingEventSink): void {
    this.sink = sink;
  }

  async location(sessionId: string, point: LocationPointDto): Promise<void> {
    await this.sink?.location(sessionId, point);
  }

  async ended(event: SessionEndedEvent): Promise<void> {
    await this.sink?.ended(event);
  }

  async status(event: SessionStatusEvent): Promise<void> {
    await this.sink?.status(event);
  }
}
