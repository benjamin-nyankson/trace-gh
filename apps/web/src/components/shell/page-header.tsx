'use client';

import { Menu } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { useSignedIn } from '@/lib/auth/signed-in';
import { useUnreadCount } from '@/lib/queries';
import { useUiStore } from '@/stores/ui-store';
import { NotificationBell } from './notification-bell';

/**
 * Page title row: menu button (mobile), title and description, page tools, then the
 * global actions (notifications, theme).
 */
export function PageHeader({
  title,
  description,
  tools,
  unreadNotifications,
}: {
  title: ReactNode;
  description?: ReactNode;
  tools?: ReactNode;
  unreadNotifications?: number;
}): ReactNode {
  const signedIn = useSignedIn();
  // Inside the app the bell fetches its own count; reference pages pass a fixed value.
  const liveUnread = useUnreadCount(signedIn !== null && unreadNotifications === undefined);
  const drawerOpen = useUiStore((s) => s.drawerOpen);
  const setDrawerOpen = useUiStore((s) => s.setDrawerOpen);
  return (
    <header className="flex flex-wrap items-start gap-3">
      <Button
        size="icon"
        className="md:hidden"
        data-drawer-trigger=""
        aria-label="Open navigation"
        aria-expanded={drawerOpen}
        onClick={() => {
          setDrawerOpen(true);
        }}
      >
        <Menu aria-hidden="true" />
      </Button>
      <div className="min-w-0 flex-[1_1_200px] md:flex-[1_1_280px]">
        <h1 className="text-xl font-semibold tracking-[-0.015em]">{title}</h1>
        {description ? <p className="text-muted text-pretty">{description}</p> : null}
      </div>
      <div className="flex flex-wrap items-center gap-2 max-md:w-full max-md:[&>.page-tool]:flex-1 max-md:order-last">
        {tools}
      </div>
      <div className="flex items-center gap-1 max-md:ml-auto">
        <NotificationBell unread={unreadNotifications ?? liveUnread} />
        <ThemeToggle />
      </div>
    </header>
  );
}
