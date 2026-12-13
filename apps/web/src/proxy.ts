import { type NextRequest, NextResponse } from 'next/server';
import { buildCsp } from '@/lib/csp';

/**
 * Adds a per-request Content Security Policy with a fresh script nonce. Next.js reads the
 * nonce from the request's CSP header and applies it to its own scripts; the root layout
 * reads `x-nonce` for the theme script.
 */
export function proxy(request: NextRequest): NextResponse {
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const csp = buildCsp({
    nonce,
    dev: process.env.NODE_ENV === 'development',
    mapStyleUrls: [
      process.env.NEXT_PUBLIC_MAP_STYLE_URL_DARK,
      process.env.NEXT_PUBLIC_MAP_STYLE_URL_LIGHT,
    ],
  });

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set('Content-Security-Policy', csp);
  return response;
}

export const config = {
  matcher: [
    {
      // Pages only: not the API proxy, the Socket.IO stream or static files.
      source:
        '/((?!api|socket.io|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|ico|webmanifest|json|mjs)$).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
