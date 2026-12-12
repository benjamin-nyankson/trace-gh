import { describe, expect, it } from 'vitest';
import { GET } from './route';

describe('GET /health (web)', () => {
  it('returns the liveness envelope without caching', async () => {
    const res = GET();
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    await expect(res.json()).resolves.toEqual({ data: { status: 'ok' } });
  });
});
