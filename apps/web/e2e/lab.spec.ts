import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { openApp } from './helpers';

async function positions(page: Page): Promise<string[]> {
  return page
    .getByTestId('lab-devices')
    .locator('g[data-label]')
    .evaluateAll((nodes) =>
      nodes.map(
        (n) =>
          `${n.getAttribute('data-label') ?? ''}@${n.getAttribute('data-x') ?? ''},${n.getAttribute('data-y') ?? ''}`,
      ),
    );
}

test.describe('synthetic telecom lab', () => {
  test('is labelled synthetic, animates, resets deterministically and sends nothing out', async ({
    page,
  }) => {
    const requested: string[] = [];
    page.on('request', (request) => {
      requested.push(request.url());
    });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await openApp(page, '/design-system/lab');

    await expect(page.getByRole('note', { name: 'Synthetic simulation' })).toContainText(
      'SYNTHETIC SIMULATION',
    );
    await expect(page.getByTestId('lab-watermark')).toHaveText('SIMULATION');
    await expect(page.getByTestId('lab-map').getByText('SYNTHETIC', { exact: true })).toBeVisible();
    await expect(page.getByTestId('lab-towers').locator('g[data-label]')).toHaveCount(5);

    const start = await positions(page);
    await page.getByRole('button', { name: 'Play' }).click();
    await expect(page.getByText('Running · 1×')).toBeVisible();
    await expect(page.getByTestId('lab-tick')).not.toHaveText('Tick 0 / 120');
    await page.getByRole('button', { name: 'Pause' }).click();
    expect(await positions(page)).not.toEqual(start);

    await page.getByRole('button', { name: 'Reset' }).click();
    await page
      .getByRole('dialog', { name: 'Reset to tick 0?' })
      .getByRole('button', { name: 'Reset' })
      .click();
    await expect(page.getByTestId('lab-tick')).toHaveText('Tick 0 / 120');
    expect(await positions(page)).toEqual(start);

    // Keyboard: Step is reachable and works.
    await page.getByRole('button', { name: 'Step' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('lab-tick')).toHaveText('Tick 1 / 120');

    const appHost = new URL(page.url()).host;
    const offOrigin = requested.filter((url) => {
      const parsed = new URL(url);
      return parsed.protocol.startsWith('http') && parsed.host !== appHost;
    });
    expect(requested.length).toBeGreaterThan(0);
    expect(offOrigin).toEqual([]);
  });

  for (const theme of ['dark', 'light'] as const) {
    for (const width of [1440, 390]) {
      test(`fits and has no accessibility violations (${theme}, ${String(width)}px)`, async ({
        page,
      }) => {
        await page.addInitScript((t) => {
          localStorage.setItem('tracegh-theme', t);
        }, theme);
        await page.setViewportSize({ width, height: 900 });
        await openApp(page, '/design-system/lab');
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        expect(overflow).toBeLessThanOrEqual(0);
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
});
