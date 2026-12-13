/**
 * Where to go after signing in. Only same-site paths are allowed (no "//host" or "http:"),
 * so a crafted link can't send someone to another website.
 */
export function safeNext(next: string | null | undefined, fallback = '/overview'): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) {
    return fallback;
  }
  if (next.startsWith('/login') || next.startsWith('/register')) return fallback;
  return next;
}
