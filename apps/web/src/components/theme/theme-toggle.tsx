'use client';

import { Moon, Sun } from 'lucide-react';
import { useSyncExternalStore, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { applyTheme, readTheme, type Theme } from '@/lib/theme';

/** Subscribes to <html data-theme>, which THEME_INIT_SCRIPT sets before first paint. */
function subscribe(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  return () => {
    observer.disconnect();
  };
}

export function useTheme(): Theme | null {
  return useSyncExternalStore<Theme | null>(subscribe, readTheme, () => null);
}

/** Switches between dark and light and remembers the choice on this device. */
export function ThemeToggle({ className }: { className?: string }): ReactNode {
  const theme = useTheme();
  const next: Theme = theme === 'light' ? 'dark' : 'light';
  const label = `Switch to ${next} theme`;
  return (
    <Button
      variant="ghost"
      size="icon"
      className={className}
      aria-label={label}
      title={label}
      onClick={() => {
        applyTheme(next);
      }}
    >
      {theme === 'light' ? <Moon aria-hidden="true" /> : <Sun aria-hidden="true" />}
    </Button>
  );
}
