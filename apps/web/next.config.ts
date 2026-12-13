import type { NextConfig } from 'next';

// Server-only: the API origin is used for the same-origin proxy and is never exposed
// to the browser bundle (no NEXT_PUBLIC_ prefix).
const apiOrigin = process.env['API_ORIGIN'] ?? 'http://localhost:4000';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  rewrites: () =>
    Promise.resolve([
      { source: '/api/v1/:path*', destination: `${apiOrigin}/v1/:path*` },
      // Live sharing stream (Socket.IO, no trailing slash) through the same origin, so the
      // HttpOnly sign-in cookie is sent and the API sees this site's Origin.
      { source: '/socket.io', destination: `${apiOrigin}/socket.io` },
    ]),
  headers: () =>
    Promise.resolve([
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'DENY' },
          // Geolocation only for this origin's own pages (consent-based sharing, Phase 6);
          // embedded third-party frames can never request it.
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(self)' },
        ],
      },
    ]),
};

export default nextConfig;
