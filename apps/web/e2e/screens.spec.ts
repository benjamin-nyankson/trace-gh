import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import type { Role } from '@tracegh/constants';
import { stubApi } from './api-stub';
import { openApp } from './helpers';

/** Signed-in screens against a synthetic API stub: heading, no overflow, no axe violations. */
const SCREENS: { path: string; heading: string; role?: Role }[] = [
  { path: '/overview', heading: 'Overview' },
  { path: '/lookup', heading: 'Phone Lookup' },
  { path: '/fraud', heading: 'Scam checker' },
  { path: '/reports', heading: 'My reports' },
  { path: '/reports/new', heading: 'Report a number' },
  { path: '/notifications', heading: 'Notifications' },
  { path: '/devices', heading: 'My devices' },
  { path: '/live', heading: 'Live Tracking' },
  { path: '/history', heading: 'Location history' },
  { path: '/lab', heading: 'Telecom Lab' },
  { path: '/settings', heading: 'Settings' },
  { path: '/admin', heading: 'Admin overview', role: 'ADMIN' },
  { path: '/admin/moderation', heading: 'Moderation', role: 'MODERATOR' },
  { path: '/admin/audit', heading: 'Audit logs', role: 'ADMIN' },
];

async function open(page: Page, path: string, role: Role = 'USER'): Promise<string[]> {
  const stub = await stubApi(page, role);
  await openApp(page, path);
  return stub.unhandled;
}

for (const s of SCREENS) {
  test.describe(s.path, () => {
    for (const theme of ['dark', 'light'] as const) {
      for (const width of [1440, 390]) {
        test(`${theme} ${String(width)}px: renders, fits and passes axe`, async ({ page }) => {
          test.setTimeout(60_000);
          await page.addInitScript((t) => {
            localStorage.setItem('tracegh-theme', t);
          }, theme);
          await page.setViewportSize({ width, height: 900 });
          const unhandled = await open(page, s.path, s.role);
          await expect(page.getByRole('heading', { level: 1, name: s.heading })).toBeVisible();
          // Let queries settle before measuring and scanning.
          await page.waitForLoadState('networkidle');
          const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
          );
          expect(overflow).toBeLessThanOrEqual(0);
          const axe = await new AxeBuilder({ page })
            // MapLibre's canvas region is checked in map.spec; exclude it here.
            .exclude('.maplibregl-map')
            .analyze();
          expect(
            axe.violations.map(
              (v) =>
                `${v.id}: ${v.nodes.map((n) => `${n.target.join(' ')} ${n.failureSummary ?? ''}`.slice(0, 300)).join(' | ')}`,
            ),
          ).toEqual([]);
          expect(unhandled).toEqual([]);
          await page.screenshot({
            path: `test-results/screens/${s.path.replace(/\//g, '_')}-${String(width)}-${theme}.png`,
            fullPage: true,
          });
        });
      }
    }
  });
}

test('phone lookup shows the national format and only the mask for history', async ({ page }) => {
  const stub = await stubApi(page);
  await openApp(page, '/lookup');
  await page.getByLabel('Phone number').fill('0541234506');
  await page.getByRole('button', { name: 'Look up' }).click();
  await expect(page.getByText('054 123 4506').first()).toBeVisible();
  await expect(page.getByText('Original allocation only.', { exact: false })).toBeVisible();
  const sent = stub.sent.find((r) => r.key === 'POST /numbers/lookup');
  expect(sent?.body).toContain('0541234506');
  // The number never goes into the page URL.
  expect(page.url()).not.toContain('0541234506');
});

test('audit logs are refused to moderators, with a way to Moderation', async ({ page }) => {
  await stubApi(page, 'MODERATOR');
  await openApp(page, '/admin/audit');
  await expect(page.getByRole('link', { name: 'Go to Moderation' })).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Main' }).first();
  await expect(nav.getByRole('link', { name: 'Audit logs' })).toHaveCount(0);
});

test('audit log filters show removable chips and "Clear all"', async ({ page }) => {
  const stub = await stubApi(page, 'ADMIN');
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page, '/admin/audit');
  await expect(page.getByText('No account').first()).toBeVisible();
  await page.getByLabel('Outcome').selectOption('FAILURE');
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByRole('button', { name: 'Remove filter Failure' })).toBeVisible();
  expect(stub.sent.some((r) => r.key === 'GET /admin/audit' && r.body === null)).toBe(true);
  await page.getByRole('button', { name: 'Clear all' }).click();
  await expect(page.getByRole('button', { name: 'Remove filter Failure' })).toHaveCount(0);
});

test('signed-out visitors are sent to sign in', async ({ page }) => {
  await page.route('**/api/v1/**', (route) =>
    route.fulfill({
      status: 401,
      json: {
        code: 'UNAUTHENTICATED',
        message: 'Sign in',
        requestId: 'req-test-401',
        details: null,
      },
    }),
  );
  await page.goto('/overview', { waitUntil: 'domcontentloaded' });
  await expect(page).toHaveURL(/\/login/, { timeout: 30_000 });
});
