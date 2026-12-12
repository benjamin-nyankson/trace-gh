'use client';

import { Dialog as DialogPrimitive } from 'radix-ui';
import { X } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import type { Role } from '@tracegh/constants';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { useUiStore } from '@/stores/ui-store';
import { Sidebar } from './sidebar';

export interface AppShellProps {
  role: Role;
  children: ReactNode;
  /** Persistent bar shown at the top of the content while sharing (see SharingBar). */
  banner?: ReactNode;
  /** Extra sidebar section (map layers on map screens). */
  sidebarExtra?: ReactNode;
  sidebarFooter?: ReactNode;
}

/**
 * Signed-in layout: sidebar (220px desktop, 64px icon rail on tablet, drawer on mobile),
 * skip link and main landmark. Layout breakpoints match the approved designs: 768px and 1024px.
 */
export function AppShell({
  role,
  children,
  banner,
  sidebarExtra,
  sidebarFooter,
}: AppShellProps): ReactNode {
  const collapsed = useUiStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);
  const drawerOpen = useUiStore((s) => s.drawerOpen);
  const setDrawerOpen = useUiStore((s) => s.setDrawerOpen);

  // Marks the shell as interactive (used by browser tests to wait for hydration).
  useEffect(() => {
    document.documentElement.dataset['hydrated'] = 'true';
  }, []);

  // The drawer only exists below 768px: close it if the window grows past that.
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)');
    const onChange = (e: MediaQueryListEvent): void => {
      if (e.matches) setDrawerOpen(false);
    };
    mq.addEventListener('change', onChange);
    return () => {
      mq.removeEventListener('change', onChange);
    };
  }, [setDrawerOpen]);

  return (
    <div className="flex min-h-dvh">
      <a
        href="#main"
        className="sr-only z-70 rounded-md bg-surface px-3 py-2 font-semibold focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to main content
      </a>
      <aside
        aria-label="Primary"
        data-collapsed={collapsed || undefined}
        className={cn(
          'sticky top-0 z-40 hidden h-dvh w-16 shrink-0 border-r border-border bg-sidebar md:block',
          !collapsed && 'lg:w-[220px]',
        )}
      >
        <Sidebar
          role={role}
          variant="rail"
          collapsed={collapsed}
          onToggleCollapsed={toggleSidebar}
          extra={sidebarExtra}
          footer={sidebarFooter}
        />
      </aside>

      <DialogPrimitive.Root open={drawerOpen} onOpenChange={setDrawerOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-scrim md:hidden" />
          <DialogPrimitive.Content
            aria-describedby={undefined}
            onCloseAutoFocus={(e) => {
              // The drawer is opened from the page header, not a Radix Trigger: return focus there.
              e.preventDefault();
              document.querySelector<HTMLElement>('[data-drawer-trigger]')?.focus();
            }}
            className="fixed inset-y-0 left-0 z-50 w-[260px] max-w-[85vw] border-r border-border bg-sidebar md:hidden"
          >
            <DialogPrimitive.Title className="sr-only">Navigation</DialogPrimitive.Title>
            <DialogPrimitive.Close asChild>
              <Button
                variant="ghost"
                size="icon"
                className="absolute top-2 right-2 z-10"
                aria-label="Close navigation"
              >
                <X aria-hidden="true" />
              </Button>
            </DialogPrimitive.Close>
            <Sidebar
              role={role}
              variant="drawer"
              onNavigate={() => {
                setDrawerOpen(false);
              }}
              extra={sidebarExtra}
              footer={sidebarFooter}
            />
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>

      <main
        id="main"
        tabIndex={-1}
        className="flex min-w-0 flex-1 flex-col gap-3 px-3 pt-2.5 pb-20 outline-none md:px-4 md:pt-3"
      >
        {banner}
        {children}
      </main>
    </div>
  );
}
