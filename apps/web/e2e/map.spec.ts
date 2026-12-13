import { expect as baseExpect, test, type Locator, type Page } from '@playwright/test';
import { openApp, stubTiles, TILE_HOST } from './helpers';

const expect = baseExpect.configure({ timeout: 20_000 });

function mapRegion(page: Page): Locator {
  return page.getByRole('region', { name: 'Map of Ghana' });
}

async function zoomOf(map: Locator): Promise<number> {
  return Number(await map.getAttribute('data-zoom'));
}

async function bearingOf(map: Locator): Promise<number> {
  return Number(await map.getAttribute('data-bearing'));
}

async function openMap(page: Page, tiles: Parameters<typeof openApp>[2] = 'ok'): Promise<Locator> {
  await openApp(page, '/design-system', tiles);
  const map = mapRegion(page);
  await map.scrollIntoViewIfNeeded();
  return map;
}

test.describe('Ghana map', () => {
  // WebGL runs in software in headless Chrome; with parallel workers a map can take a while.
  test.describe.configure({ timeout: 90_000 });
  test.use({ actionTimeout: 15_000 });
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    // Records any attempt to read the device location (the map must never do this).
    await page.addInitScript(() => {
      const w = window as unknown as { __geoCalls: number };
      w.__geoCalls = 0;
      const geo = navigator.geolocation as unknown as Record<string, unknown>;
      for (const fn of ['getCurrentPosition', 'watchPosition']) {
        geo[fn] = () => {
          w.__geoCalls += 1;
        };
      }
    });
  });

  test('opens on the whole of Ghana with no location access or leakage', async ({ page }) => {
    const hosts = new Set<string>();
    const coordinateParams: string[] = [];
    page.on('request', (req) => {
      const u = new URL(req.url());
      hosts.add(u.origin);
      if (/[?&](lat|lng|lon|latitude|longitude)=/i.test(u.search)) coordinateParams.push(u.href);
    });
    const map = await openMap(page);
    await expect(map).toHaveAttribute('data-map-status', 'ready');
    await expect(map).toHaveAttribute('data-regions-visible', 'true');
    await expect(map).toHaveAttribute('data-roads-visible', 'true');
    // Fitted to Ghana's extent: the zoom is set by the bounds, not left at the world view.
    await expect.poll(() => zoomOf(map)).toBeGreaterThan(5);
    expect(await zoomOf(map)).toBeLessThan(7.5);
    await expect(map.getByRole('link', { name: '© OpenStreetMap contributors' })).toBeVisible();
    await expect(map.getByRole('link', { name: 'Boundaries: geoBoundaries' })).toBeVisible();

    const origin = new URL(page.url()).origin;
    expect([...hosts].filter((h) => h !== origin && h !== TILE_HOST)).toEqual([]);
    expect(coordinateParams).toEqual([]);
    expect(
      await page.evaluate(() => (window as unknown as { __geoCalls: number }).__geoCalls),
    ).toBe(0);
  });

  test('zoom, rotate and reset controls work', async ({ page }) => {
    const map = await openMap(page);
    await expect(map).toHaveAttribute('data-map-status', 'ready');
    await expect.poll(() => zoomOf(map)).toBeGreaterThan(5);
    const start = await zoomOf(map);

    // Each button zooms by one level with an animation; wait for it to settle before the next.
    const settlesAt = (target: number) =>
      expect.poll(async () => Math.abs((await zoomOf(map)) - target)).toBeLessThan(0.05);
    await map.getByRole('button', { name: 'Zoom in' }).click();
    await settlesAt(start + 1);
    await map.getByRole('button', { name: 'Zoom out' }).click();
    await settlesAt(start);
    await map.getByRole('button', { name: 'Zoom out' }).click();
    await settlesAt(start - 1);

    // Keyboard rotation on the focused map canvas (MapLibre: Shift + arrow keys).
    await map.locator('canvas').focus();
    await page.keyboard.press('Shift+ArrowRight');
    await page.keyboard.press('Shift+ArrowRight');
    await expect.poll(async () => Math.abs(await bearingOf(map))).toBeGreaterThan(5);
    await map.getByRole('button', { name: 'Reset north' }).click();
    await expect.poll(() => bearingOf(map)).toBe(0);

    await map.getByRole('button', { name: 'Show all of Ghana' }).click();
    await settlesAt(start);
  });

  test('full screen opens and closes', async ({ page }) => {
    const map = await openMap(page);
    await map.getByRole('button', { name: 'Full screen' }).click();
    await expect(map.getByRole('button', { name: 'Exit full screen' })).toBeVisible();
    expect(
      await page.evaluate(() => document.fullscreenElement?.getAttribute('aria-label') ?? null),
    ).toBe('Map of Ghana');
    await map.getByRole('button', { name: 'Exit full screen' }).click();
    await expect(map.getByRole('button', { name: 'Full screen' })).toBeVisible();
    expect(await page.evaluate(() => document.fullscreenElement)).toBeNull();
  });

  test('layer toggles change what the map shows', async ({ page }) => {
    const map = await openMap(page);
    await expect(map).toHaveAttribute('data-map-status', 'ready');
    const layers = page.getByRole('region', { name: 'Map layers' });
    await layers.getByRole('checkbox', { name: 'Roads' }).uncheck();
    await expect(map).toHaveAttribute('data-roads-visible', 'false');
    await layers.getByRole('checkbox', { name: 'Regions' }).uncheck();
    await expect(map).toHaveAttribute('data-regions-visible', 'false');
    await layers.getByRole('checkbox', { name: 'Roads' }).check();
    await layers.getByRole('checkbox', { name: 'Regions' }).check();
    await expect(map).toHaveAttribute('data-roads-visible', 'true');
    await expect(map).toHaveAttribute('data-regions-visible', 'true');
    await expect(layers.getByRole('checkbox', { name: 'Satellite' })).toBeDisabled();
    await expect(layers.getByRole('checkbox', { name: 'Terrain' })).toBeDisabled();
  });

  test('falls back to region outlines when the map service is unreachable, then recovers', async ({
    page,
  }) => {
    const map = await openMap(page, 'style-down');
    await expect(map).toHaveAttribute('data-map-status', 'fallback');
    await expect(map.getByText('Base map unavailable')).toBeVisible();
    await expect(map).toHaveAttribute('data-regions-visible', 'true');
    await expect(map).toHaveAttribute('data-roads-visible', 'false');
    await expect(
      page.getByRole('region', { name: 'Map layers' }).getByRole('checkbox', { name: 'Roads' }),
    ).toBeDisabled();

    await stubTiles(page, 'ok');
    await map.getByRole('button', { name: 'Retry' }).click();
    await expect(map).toHaveAttribute('data-map-status', 'ready');
    await expect(map.getByText('Base map unavailable')).toBeHidden();
  });

  test('falls back when tiles keep failing after the style loads', async ({ page }) => {
    const map = await openMap(page, 'tiles-down');
    await expect(map).toHaveAttribute('data-map-status', 'fallback');
    await expect(map).toHaveAttribute('data-regions-visible', 'true');
  });

  test('search finds a region by its capital and zooms to it', async ({ page }) => {
    const map = await openMap(page);
    await expect(map).toHaveAttribute('data-map-status', 'ready');
    await expect.poll(() => zoomOf(map)).toBeGreaterThan(5);
    const start = await zoomOf(map);
    const box = map.getByRole('combobox', { name: 'Search places' });
    await box.fill('Tamale');
    await expect(map.getByRole('option', { name: /Northern Region/ })).toBeVisible();
    await box.press('Enter');
    await expect(box).toHaveValue('Northern Region');
    await expect.poll(() => zoomOf(map)).toBeGreaterThan(start + 0.3);
  });

  test('tablet shows the layers menu inside the map', async ({ page }) => {
    await page.setViewportSize({ width: 900, height: 900 });
    const map = await openMap(page);
    const menu = map.locator('summary[aria-label="Map layers"]');
    await expect(menu).toBeVisible();
    await menu.click();
    await map.getByRole('checkbox', { name: 'Roads' }).uncheck();
    await expect(map).toHaveAttribute('data-roads-visible', 'false');
  });

  test('mobile keeps a usable map without page overflow', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const map = await openMap(page);
    await expect(map).toHaveAttribute('data-map-status', 'ready');
    const box = await map.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(320);
    expect(box?.width ?? 0).toBeLessThanOrEqual(390);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await expect(map.getByRole('combobox', { name: 'Search places' })).toBeVisible();
  });
});
