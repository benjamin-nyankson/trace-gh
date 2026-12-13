import { DEFAULT_STYLE_URLS, isAllowedStyleUrl } from '@/lib/map/config';

/**
 * Content Security Policy for every page (Phase 11). Scripts need the per-request nonce
 * ('strict-dynamic' lets those scripts load the app's own chunks); nothing else may run.
 *
 * - style-src keeps 'unsafe-inline' because MapLibre, Recharts and React set element style
 *   attributes, which nonces cannot cover. Styles cannot run code.
 * - connect-src: this origin (the API proxy and the Socket.IO stream) and the map tile host.
 * - worker-src: MapLibre's worker is served from this origin; blob: for its fallback.
 * - frame-ancestors 'none': the app can never be embedded (clickjacking).
 * - No upgrade-insecure-requests: HTTPS and HSTS belong to the hosting layer, and the local
 *   production build is served over http://localhost.
 */
export function buildCsp(options: {
  nonce: string;
  dev: boolean;
  mapStyleUrls?: (string | undefined)[];
}): string {
  const mapOrigins = new Set<string>();
  for (const url of [
    ...Object.values(DEFAULT_STYLE_URLS),
    ...(options.mapStyleUrls ?? []).filter(isAllowedStyleUrl),
  ]) {
    mapOrigins.add(new URL(url).origin);
  }
  const maps = [...mapOrigins].join(' ');
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${options.nonce}' 'strict-dynamic'${options.dev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${maps}`,
    "font-src 'self'",
    `connect-src 'self' ${maps}${options.dev ? ' ws:' : ''}`,
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];
  return directives.join('; ');
}
