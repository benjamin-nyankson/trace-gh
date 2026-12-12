import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { openApp } from './helpers';

test('skip link is the first tab stop and moves focus to main', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Skip to main content' });
  await expect(skip).toBeFocused();
  await expect(skip).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main')).toBeFocused();
});

test('sidebar links are reachable by keyboard in order', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await page.keyboard.press('Tab'); // skip link
  await page.keyboard.press('Tab'); // brand
  await page.keyboard.press('Tab'); // collapse
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Overview', exact: true }).first()).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Phone Lookup' }).first()).toBeFocused();
});

test('mobile drawer opens, traps focus, closes with Escape and returns focus', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openApp(page);
  // Radix hides content outside the open drawer from assistive tech, so locate by label.
  const menu = page.locator('button[aria-label="Open navigation"]');
  await menu.focus();
  await page.keyboard.press('Enter');
  const drawer = page.getByRole('dialog', { name: 'Navigation' });
  await expect(drawer).toBeVisible();
  await expect(menu).toHaveAttribute('aria-expanded', 'true');

  // Focus stays inside the drawer while tabbing.
  for (let i = 0; i < 25; i += 1) await page.keyboard.press('Tab');
  expect(await drawer.evaluate((el) => el.contains(document.activeElement))).toBe(true);

  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await expect(menu).toBeFocused();
});

test('dialog traps focus, closes with Escape and returns focus to its trigger', async ({
  page,
}) => {
  await openApp(page);
  const trigger = page.getByRole('button', { name: 'Delete this trail…' });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Delete this trail?' });
  await expect(dialog).toBeVisible();
  for (let i = 0; i < 5; i += 1) await page.keyboard.press('Tab');
  expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

test('tabs and segmented controls work with arrow keys', async ({ page }) => {
  await openApp(page);
  const reportsTab = page.getByRole('tab', { name: 'Reports (27)' });
  await reportsTab.focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Disputes (4)' })).toHaveAttribute(
    'aria-selected',
    'true',
  );

  const sevenDays = page.getByRole('radio', { name: '7 days' });
  await page.getByRole('tab', { name: 'Reports (27)' }).click();
  await page.getByRole('radio', { name: '14 days' }).focus();
  await page.keyboard.press('ArrowLeft');
  await expect(sevenDays).toBeChecked();
});

test('password visibility toggle is a labelled button', async ({ page }) => {
  await openApp(page);
  const input = page.getByLabel('Password', { exact: true });
  await expect(input).toHaveAttribute('type', 'password');
  await page.getByRole('button', { name: 'Show password' }).click();
  await expect(input).toHaveAttribute('type', 'text');
  await expect(page.getByRole('button', { name: 'Hide password' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('field errors are linked to their input', async ({ page }) => {
  await openApp(page);
  const phone = page.getByLabel('Phone number');
  await expect(phone).toHaveAttribute('aria-invalid', 'true');
  await expect(phone).toHaveAccessibleDescription(/Enter a Ghana number/);
});

for (const theme of ['dark', 'light'] as const) {
  for (const width of [1440, 390]) {
    test(`no automated accessibility violations (${theme}, ${String(width)}px)`, async ({
      page,
    }) => {
      await page.addInitScript((t) => {
        localStorage.setItem('tracegh-theme', t);
      }, theme);
      await page.setViewportSize({ width, height: 900 });
      await openApp(page);
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
        .analyze();
      expect(
        results.violations.map(
          (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
        ),
      ).toEqual([]);
    });
  }
}
