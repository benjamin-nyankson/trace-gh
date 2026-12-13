// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { applyTheme, readTheme, resolveTheme, THEME_INIT_SCRIPT, THEME_STORAGE_KEY } from './theme';

function runInitScript(): void {
  // Executes the exact inline script shipped in <head>, as the browser would.
  const el = document.createElement('script');
  el.textContent = THEME_INIT_SCRIPT;
  document.head.appendChild(el);
  el.remove();
}

afterEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset['theme'];
});

describe('theme', () => {
  it('resolves only known themes and defaults to dark', () => {
    expect(resolveTheme('light')).toBe('light');
    expect(resolveTheme('dark')).toBe('dark');
    expect(resolveTheme('purple')).toBe('dark');
    expect(resolveTheme(null)).toBe('dark');
  });

  it('init script applies the stored theme', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'light');
    runInitScript();
    expect(document.documentElement.dataset['theme']).toBe('light');
  });

  it('init script falls back to dark for missing or invalid values', () => {
    runInitScript();
    expect(document.documentElement.dataset['theme']).toBe('dark');
    localStorage.setItem(THEME_STORAGE_KEY, '<script>');
    runInitScript();
    expect(document.documentElement.dataset['theme']).toBe('dark');
  });

  it('applyTheme sets the attribute and persists the choice', () => {
    applyTheme('light');
    expect(readTheme()).toBe('light');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
  });
});

describe('system theme preference', () => {
  function mockDark(dark: boolean): void {
    const value = (query: string): Pick<MediaQueryList, 'matches'> & Record<string, unknown> => ({
      matches: dark && query.includes('dark'),
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    });
    // The inline script runs against the document's own window, which can differ from the
    // test global, so the mock goes on both.
    for (const target of [window, document.defaultView]) {
      if (target) Object.defineProperty(target, 'matchMedia', { configurable: true, value });
    }
  }

  it('init script resolves System through the device setting', () => {
    // jsdom's own matchMedia reports no dark preference to inline scripts.
    localStorage.setItem(THEME_STORAGE_KEY, 'system');
    runInitScript();
    expect(document.documentElement.dataset['theme']).toBe('light');
  });

  it('applyThemePreference stores System and applies the device theme', async () => {
    const { applyThemePreference, readThemePreference } = await import('./theme');
    mockDark(false);
    applyThemePreference('system');
    expect(readThemePreference()).toBe('system');
    expect(readTheme()).toBe('light');
  });
});
