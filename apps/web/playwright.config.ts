import { defineConfig } from '@playwright/test';

const PORT = Number(process.env['E2E_PORT'] ?? 3100);

/**
 * Browser checks for the design system: keyboard, layouts at the approved widths, theme
 * persistence and an automated accessibility scan. Uses the installed Google Chrome
 * (channel "chrome"), so no browser download is needed. Runs against a production build.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  // Each map renders WebGL in software; capping workers keeps page loads within the timeouts.
  workers: process.env['CI'] ? 2 : '50%',
  forbidOnly: Boolean(process.env['CI']),
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${String(PORT)}`,
    channel: 'chrome',
    headless: true,
  },
  webServer: {
    command: `pnpm exec next start --port ${String(PORT)} --hostname 127.0.0.1`,
    url: `http://127.0.0.1:${String(PORT)}/health`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
