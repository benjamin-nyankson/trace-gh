import { expect, test } from '@playwright/test';
import { openApp } from './helpers';

const KEY = 'tracegh-theme';

test('dark is the default theme', async ({ page }) => {
  await openApp(page);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('theme choice persists across reloads and pages', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Switch to light theme' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  expect(await page.evaluate((k) => localStorage.getItem(k), KEY)).toBe('light');

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.getByRole('button', { name: 'Switch to dark theme' })).toBeVisible();
});

test('stored theme is applied before first paint (no flash)', async ({ page }) => {
  await page.addInitScript((k) => {
    localStorage.setItem(k, 'light');
    // Record the theme at the earliest point the document's styles can apply.
    document.addEventListener('readystatechange', () => {
      if (document.readyState === 'interactive') {
        (window as unknown as { __themeAtInteractive: string | undefined }).__themeAtInteractive =
          document.documentElement.dataset['theme'];
      }
    });
  }, KEY);
  // Block scripts other than inline ones to prove the inline head script alone sets the theme.
  await page.route('**/_next/static/**/*.js', (route) => route.abort());
  await page.goto('/design-system');
  const atInteractive = await page.evaluate(
    () => (window as unknown as { __themeAtInteractive: string | undefined }).__themeAtInteractive,
  );
  expect(atInteractive).toBe('light');
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(bg).toBe('rgb(241, 245, 247)');
});

test('an invalid stored value falls back to dark', async ({ page }) => {
  await page.addInitScript((k) => {
    localStorage.setItem(k, 'purple');
  }, KEY);
  await openApp(page);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});
