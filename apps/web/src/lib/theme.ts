export const THEMES = ['dark', 'light'] as const;
export type Theme = (typeof THEMES)[number];
/** What the person chose in Settings: a theme, or follow the device (screen 18). */
export type ThemePreference = Theme | 'system';

/** Dark is the product default (DESIGN.md). */
export const DEFAULT_THEME: Theme = 'dark';
export const THEME_STORAGE_KEY = 'tracegh-theme';
const DARK_QUERY = '(prefers-color-scheme: dark)';

export function isTheme(value: unknown): value is Theme {
  return value === 'dark' || value === 'light';
}

/** Returns the stored theme, or the default when nothing valid is stored. */
export function resolveTheme(stored: string | null | undefined): Theme {
  return isTheme(stored) ? stored : DEFAULT_THEME;
}

/**
 * Inline script for <head>. It runs before the first paint, so the stored theme is applied
 * without a flash of the wrong theme. It must stay self-contained (no imports).
 */
export const THEME_INIT_SCRIPT = `(function(){var d=${JSON.stringify(DEFAULT_THEME)};try{var t=localStorage.getItem(${JSON.stringify(
  THEME_STORAGE_KEY,
)});if(t==='system'){t=window.matchMedia&&window.matchMedia(${JSON.stringify(DARK_QUERY)}).matches?'dark':'light';}document.documentElement.dataset.theme=(t==='light'||t==='dark')?t:d;}catch(e){document.documentElement.dataset.theme=d;}})();`;

export function readTheme(): Theme {
  if (typeof document === 'undefined') return DEFAULT_THEME;
  return resolveTheme(document.documentElement.dataset['theme']);
}

function systemTheme(): Theme {
  return typeof window !== 'undefined' && window.matchMedia(DARK_QUERY).matches ? 'dark' : 'light';
}

export function readThemePreference(): ThemePreference {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'system') return 'system';
    return isTheme(stored) ? stored : readTheme();
  } catch {
    return readTheme();
  }
}

function store(value: ThemePreference): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, value);
  } catch {
    // Storage can be unavailable (private mode, blocked). The theme still applies for this page.
  }
}

export function applyTheme(theme: Theme): void {
  document.documentElement.dataset['theme'] = theme;
  store(theme);
}

export function applyThemePreference(preference: ThemePreference): void {
  document.documentElement.dataset['theme'] = preference === 'system' ? systemTheme() : preference;
  store(preference);
}

/** While "System" is chosen, follows the device switching between dark and light. */
export function watchSystemTheme(): () => void {
  const media = window.matchMedia(DARK_QUERY);
  const onChange = (): void => {
    if (readThemePreference() === 'system') {
      document.documentElement.dataset['theme'] = media.matches ? 'dark' : 'light';
    }
  };
  media.addEventListener('change', onChange);
  return () => {
    media.removeEventListener('change', onChange);
  };
}
