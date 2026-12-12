import { expect, type Page } from '@playwright/test';

/** Opens a page and waits until React has hydrated the app shell. */
export async function openApp(page: Page, path = '/design-system'): Promise<void> {
  await page.goto(path);
  await expect(page.locator('html')).toHaveAttribute('data-hydrated', 'true');
}
