/** Reads one string field from an API error's `details`, if present. */
export function detailString(details: unknown, key: string): string | null {
  if (typeof details !== 'object' || details === null) return null;
  const value: unknown = Object.entries(details).find(([k]) => k === key)?.[1];
  return typeof value === 'string' ? value : null;
}
