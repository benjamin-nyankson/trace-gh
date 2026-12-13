import { expect, test, type Page } from '@playwright/test';
import { stubApi } from './api-stub';
import { openApp } from './helpers';

/**
 * Phase 11 map performance budget. MapLibre (~300 KB compressed) is loaded only by pages that
 * draw a map, once, with its worker from this origin; development builds of MapLibre are
 * never downloaded. The library is recognised by its contents, because chunks are named by
 * hash.
 */

interface Loaded {
  urls: string[];
  scriptBytes: number;
  /** Scripts whose source is the MapLibre library (chunks are named by hash). */
  mapLibrary: string[];
}

/** A class name only MapLibre's own source creates; app code never contains it. */
const MAPLIBRE_SIGNATURE = 'maplibregl-canvas';

function track(page: Page): Loaded {
  const loaded: Loaded = { urls: [], scriptBytes: 0, mapLibrary: [] };
  page.on('response', async (response) => {
    const url = response.url();
    if (!/\.(m?js)(\?|$)/.test(url) || response.status() !== 200) return;
    loaded.urls.push(url);
    try {
      const body = await response.text();
      loaded.scriptBytes += body.length;
      if (body.includes(MAPLIBRE_SIGNATURE)) loaded.mapLibrary.push(url);
    } catch {
      // Body unavailable after navigation; size and contents are then not counted.
    }
  });
  return loaded;
}

const isMapLibre = (url: string): boolean => /maplibre/i.test(url);

test('pages without a map never download MapLibre', async ({ page }) => {
  test.setTimeout(60_000);
  await stubApi(page, 'USER');
  const loaded = track(page);
  for (const path of ['/settings', '/notifications', '/reports']) {
    await openApp(page, path);
    await page.waitForLoadState('networkidle');
  }
  expect(loaded.urls.length).toBeGreaterThan(0);
  expect(loaded.mapLibrary).toEqual([]);
  expect(loaded.urls.filter(isMapLibre)).toEqual([]);
});

test('a map page loads MapLibre once, from this origin, without development builds', async ({
  page,
  baseURL,
}) => {
  test.setTimeout(60_000);
  await stubApi(page, 'USER');
  const loaded = track(page);
  await openApp(page, '/overview');
  await expect(page.locator('.maplibregl-canvas').first()).toBeVisible({ timeout: 30_000 });
  await page.waitForLoadState('networkidle');

  // The library is downloaded exactly once; its worker at most once.
  expect(loaded.mapLibrary).toHaveLength(1);
  const workers = loaded.urls.filter((u) => u.includes('maplibre-gl-worker'));
  expect(workers.length).toBeLessThanOrEqual(1);
  for (const url of loaded.urls) {
    expect(url.startsWith(baseURL ?? ''), `${url} is same-origin`).toBe(true);
    expect(url, 'no development build').not.toMatch(/-dev\./);
  }
  // Budget for all scripts on the first map page (compressed on the wire is smaller; the
  // local server does not compress, so this is the uncompressed total).
  expect(loaded.scriptBytes).toBeLessThan(4 * 1024 * 1024);
});
