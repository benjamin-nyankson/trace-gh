import { expect, test } from '@playwright/test';
import { openApp } from './helpers';

const WIDTHS = [
  { width: 1440, sidebar: 220, labels: true },
  { width: 1024, sidebar: 220, labels: true },
  { width: 768, sidebar: 64, labels: false },
  { width: 390, sidebar: 0, labels: false },
] as const;

for (const theme of ['dark', 'light'] as const) {
  for (const w of WIDTHS) {
    test(`layout at ${String(w.width)}px (${theme})`, async ({ page }) => {
      await page.addInitScript((t) => {
        localStorage.setItem('tracegh-theme', t);
      }, theme);
      await page.setViewportSize({ width: w.width, height: 900 });
      await openApp(page);

      // No horizontal page overflow at any approved width.
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);

      const rail = page.getByRole('complementary', { name: 'Primary' });
      if (w.sidebar === 0) {
        await expect(rail).toBeHidden();
        await expect(page.getByRole('button', { name: 'Open navigation' })).toBeVisible();
      } else {
        const box = await rail.boundingBox();
        expect(Math.round(box?.width ?? 0)).toBe(w.sidebar);
        const overviewLabel = rail.getByText('Overview', { exact: true });
        if (w.labels) await expect(overviewLabel).toBeVisible();
        else await expect(rail.getByRole('link', { name: 'Overview', exact: true })).toBeVisible();
      }
      await page.screenshot({
        path: `test-results/screens/design-system-${String(w.width)}-${theme}.png`,
        fullPage: true,
      });
    });
  }
}

test('admin section follows the role', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  const nav = page.getByRole('navigation', { name: 'Main' }).first();
  await expect(nav.getByRole('link', { name: 'Audit logs' })).toBeVisible();

  await page.getByRole('radiogroup', { name: 'Sidebar role' }).getByText('Moderator').click();
  await expect(nav.getByRole('link', { name: 'Moderation' })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Audit logs' })).toHaveCount(0);

  await page.getByRole('radiogroup', { name: 'Sidebar role' }).getByText('User').click();
  await expect(nav.getByRole('link', { name: 'Moderation' })).toHaveCount(0);
});

test('sidebar collapses to icons on desktop and expands again', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  const rail = page.getByRole('complementary', { name: 'Primary' });
  await page.getByRole('button', { name: 'Collapse sidebar' }).click();
  expect(Math.round((await rail.boundingBox())?.width ?? 0)).toBe(64);
  await page.getByRole('button', { name: 'Expand sidebar' }).click();
  expect(Math.round((await rail.boundingBox())?.width ?? 0)).toBe(220);
});

test('offline sharing bar disables Stop sharing', async ({ page }) => {
  await openApp(page);
  await expect(page.getByRole('button', { name: 'Stop sharing' })).toBeEnabled();
  await page.getByRole('radiogroup', { name: 'Sharing bar' }).getByText('Offline').click();
  await expect(page.getByRole('button', { name: 'Reconnect to stop sharing' })).toBeDisabled();
});
