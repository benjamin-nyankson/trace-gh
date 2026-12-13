import { expect, type Page } from '@playwright/test';

export const TILE_HOST = 'https://tiles.openfreemap.org';

/**
 * A small vector style in OpenMapTiles shape (one road layer), served instead of OpenFreeMap so
 * browser tests never depend on, or send traffic to, the real tile service.
 */
export const TEST_STYLE = {
  version: 8,
  sources: {
    openmaptiles: {
      type: 'vector',
      tiles: [`${TILE_HOST}/test-tiles/{z}/{x}/{y}.pbf`],
      maxzoom: 14,
    },
  },
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': '#0b2130' } },
    {
      id: 'highway_major',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'transportation',
      paint: { 'line-color': '#556677' },
    },
  ],
};

export type TileMode = 'ok' | 'style-down' | 'tiles-down';

/** Replaces every request to the tile host. Returns the URLs that were requested. */
export async function stubTiles(page: Page, mode: TileMode = 'ok'): Promise<string[]> {
  const requested: string[] = [];
  await page.unroute(`${TILE_HOST}/**`);
  await page.route(`${TILE_HOST}/**`, async (route) => {
    const url = route.request().url();
    requested.push(url);
    if (url.includes('/styles/')) {
      if (mode === 'style-down') {
        await route.abort('internetdisconnected');
        return;
      }
      await route.fulfill({ json: TEST_STYLE });
      return;
    }
    if (mode === 'tiles-down') {
      await route.fulfill({ status: 503, body: '' });
      return;
    }
    // An empty vector tile is valid: the area simply has no features.
    await route.fulfill({
      status: 200,
      contentType: 'application/x-protobuf',
      body: Buffer.alloc(0),
    });
  });
  return requested;
}

/** Opens a page (tile service stubbed) and waits until React has hydrated the app shell. */
export async function openApp(
  page: Page,
  path = '/design-system',
  tiles: TileMode = 'ok',
): Promise<void> {
  await stubTiles(page, tiles);
  // Hydration is the readiness signal, so don't also wait for every map tile and image.
  await page.goto(path, { waitUntil: 'domcontentloaded' });
  // Generous: the first pages of a run load while several browsers start in parallel.
  await expect(page.locator('html')).toHaveAttribute('data-hydrated', 'true', { timeout: 30_000 });
}
