import type { INestApplicationContext } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { SHARING_SOCKET } from '@tracegh/constants';
import type { Server, ServerOptions } from 'socket.io';
import type { AppConfig } from '../config/env.js';

/**
 * Socket.IO server settings: only APP_ORIGIN may connect (CORS and a handshake Origin
 * check), small message size, no client bundle served, no long-polling upgrade games.
 */
export class SharingIoAdapter extends IoAdapter {
  constructor(
    app: INestApplicationContext,
    private readonly config: AppConfig,
  ) {
    super(app);
  }

  override createIOServer(port: number, options?: ServerOptions): Server {
    const origin = this.config.APP_ORIGIN;
    const settings = {
      ...options,
      path: SHARING_SOCKET.path,
      serveClient: false,
      // Matches the web proxy rewrite for `/socket.io` (no trailing slash).
      addTrailingSlash: false,
      maxHttpBufferSize: 16 * 1024,
      cors: { origin: [origin], credentials: true, methods: ['GET', 'POST'] },
      allowRequest: (req, callback) => {
        callback(null, req.headers.origin === origin);
      },
    } as ServerOptions;
    return super.createIOServer(port, settings);
  }
}
