import { expect, test, type Page } from '@playwright/test';
import type { Role } from '@tracegh/constants';
import { stubApi } from './api-stub';
import { openApp, stubTiles } from './helpers';

/**
 * Phase 11 browser security checks: every page carries a nonce-based CSP that nothing on the
 * page violates (maps, charts and the theme script included), no service worker or offline
 * cache exists, and only the theme choice is stored in the browser.
 */

const PAGES: { path: string; role?: Role; signedIn: boolean }[] = [
  { path: '/', signedIn: false },
  { path: '/login', signedIn: false },
  { path: '/register', signedIn: false },
  { path: '/overview', signedIn: true },
  { path: '/live', signedIn: true },
  { path: '/history', signedIn: true },
  { path: '/lab', signedIn: true },
  { path: '/lookup', signedIn: true },
  { path: '/admin', role: 'ADMIN', signedIn: true },
];

async function collectViolations(page: Page): Promise<string[]> {
  const violations: string[] = [];
  await page.exposeFunction('__cspViolation', (v: string) => violations.push(v));
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => {
      (window as unknown as { __cspViolation: (v: string) => void }).__cspViolation(
        `${e.violatedDirective} ${e.blockedURI}`,
      );
    });
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error' && /Content Security Policy/i.test(msg.text())) {
      violations.push(msg.text().slice(0, 200));
    }
  });
  return violations;
}

for (const p of PAGES) {
  test(`${p.path}: nonce CSP applied and never violated`, async ({ page }) => {
    test.setTimeout(60_000);
    const violations = await collectViolations(page);
    await stubTiles(page);
    if (p.signedIn) await stubApi(page, p.role ?? 'USER');

    const response = await page.goto(p.path);
    const csp = response?.headers()['content-security-policy'] ?? '';
    const nonce = /'nonce-([^']+)'/.exec(csp)?.[1];
    expect(nonce, 'CSP carries a script nonce').toBeTruthy();
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).not.toContain('unsafe-eval');

    if (p.signedIn) {
      // The app shell marks itself ready once hydrated.
      await expect(page.locator('html')).toHaveAttribute('data-hydrated', 'true', {
        timeout: 30_000,
      });
    } else {
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 30_000 });
    }
    await page.waitForLoadState('networkidle');

    // Every inline script was given this request's nonce (theme script and framework).
    const unnonced = await page.evaluate(
      () => [...document.querySelectorAll('script')].filter((s) => !s.src && !s.nonce).length,
    );
    expect(unnonced).toBe(0);
    expect(violations).toEqual([]);
  });
}

test('a fresh nonce is issued for every request', async ({ request }) => {
  const nonces = new Set<string>();
  for (let i = 0; i < 3; i += 1) {
    const res = await request.get('/login');
    const csp = res.headers()['content-security-policy'] ?? '';
    nonces.add(/'nonce-([^']+)'/.exec(csp)?.[1] ?? '');
  }
  expect(nonces.size).toBe(3);
});

test('no service worker, offline cache or private data in browser storage', async ({ page }) => {
  test.setTimeout(60_000);
  await stubTiles(page);
  await stubApi(page, 'USER');
  await openApp(page, '/overview');
  await page.waitForLoadState('networkidle');
  await openApp(page, '/live');
  await page.waitForLoadState('networkidle');

  const state = await page.evaluate(async () => ({
    workers: (await navigator.serviceWorker.getRegistrations()).length,
    caches: await caches.keys(),
    local: Object.keys(localStorage),
    session: Object.keys(sessionStorage),
    cookies: document.cookie
      .split(';')
      .map((c) => c.trim().split('=')[0])
      .filter(Boolean),
  }));
  expect(state.workers).toBe(0);
  expect(state.caches).toEqual([]);
  expect(state.local.filter((k) => k !== 'tracegh-theme')).toEqual([]);
  expect(state.session).toEqual([]);
  // Sign-in cookies are HttpOnly, so scripts can never read them.
  expect(state.cookies.filter((c) => /tgh_(at|rt)/.test(c ?? ''))).toEqual([]);
  expect(page.url()).not.toMatch(/lat|lng|latitude|longitude/i);
});
