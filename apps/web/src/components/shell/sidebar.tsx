'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Role } from '@tracegh/constants';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/button';
import { Brand } from './brand';
import { activeNavId, adminNavFor, MAIN_NAV, type NavItem } from './nav-config';

export interface SidebarProps {
  role: Role;
  /** "rail": desktop (labels) / tablet (icons). "drawer": mobile off-canvas, always with labels. */
  variant: 'rail' | 'drawer';
  /** Desktop only: collapsed to icons. */
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
  /** Called after a link is chosen (closes the mobile drawer). */
  onNavigate?: () => void;
  /** Extra section under the navigation, for example map layers on map screens. */
  extra?: ReactNode;
  footer?: ReactNode;
}

export function Sidebar({
  role,
  variant,
  collapsed = false,
  onToggleCollapsed,
  onNavigate,
  extra,
  footer,
}: SidebarProps): ReactNode {
  const pathname = usePathname();
  const adminItems = adminNavFor(role);
  const active = activeNavId(pathname, [...MAIN_NAV, ...adminItems]);
  const drawer = variant === 'drawer';
  const navClick = onNavigate ? { onClick: onNavigate } : {};
  // In the rail, labels show from 1024px up unless collapsed; tablets get icons only.
  const labelClass = drawer ? '' : collapsed ? 'sr-only' : 'sr-only lg:not-sr-only';
  const iconOnly = !drawer && (collapsed ? 'always' : 'below-lg');

  const renderItem = (it: NavItem): ReactNode => {
    const current = it.id === active;
    const Icon = it.icon;
    return (
      <li key={it.id}>
        <Link
          href={it.href}
          title={it.label}
          aria-current={current ? 'page' : undefined}
          {...navClick}
          className={cn(
            'flex min-h-11 items-center gap-2.5 rounded-md border border-transparent px-2.5 text-text no-underline hover:bg-text/7 lg:min-h-[38px]',
            iconOnly === 'always' && 'justify-center px-0',
            iconOnly === 'below-lg' && 'max-lg:justify-center max-lg:px-0',
            current &&
              // Lighter tint in the light theme keeps the label at 4.5:1 or more.
              'border-primary-fg/45 bg-primary/26 font-semibold text-primary-fg hover:bg-primary/26 [[data-theme=light]_&]:bg-primary/14 [[data-theme=light]_&]:hover:bg-primary/14',
          )}
        >
          <Icon aria-hidden="true" className="size-4.5 shrink-0" />
          <span className={labelClass}>{it.label}</span>
        </Link>
      </li>
    );
  };

  const showText = drawer || !collapsed;
  return (
    <div className="flex h-full flex-col gap-3 overflow-x-hidden overflow-y-auto px-2.5 py-3 [scrollbar-width:thin]">
      <div className="flex items-center gap-2 px-1 pb-1.5">
        <Link href="/overview" {...navClick} className="no-underline">
          <Brand
            showText={showText}
            className={cn(!drawer && !collapsed && 'max-lg:[&>span:last-child]:sr-only')}
          />
          <span className="sr-only">, go to Overview</span>
        </Link>
        {!drawer && onToggleCollapsed ? (
          <Button
            variant="ghost"
            size="icon-sm"
            className={cn('ml-auto max-lg:hidden', collapsed && 'hidden')}
            aria-label="Collapse sidebar"
            onClick={onToggleCollapsed}
          >
            <PanelLeftClose aria-hidden="true" />
          </Button>
        ) : null}
      </div>
      {!drawer && collapsed && onToggleCollapsed ? (
        <Button
          variant="ghost"
          size="icon-sm"
          className="mx-auto max-lg:hidden"
          aria-label="Expand sidebar"
          onClick={onToggleCollapsed}
        >
          <PanelLeftOpen aria-hidden="true" />
        </Button>
      ) : null}
      <nav aria-label="Main">
        <ul className="flex flex-col gap-0.5">{MAIN_NAV.map(renderItem)}</ul>
        {adminItems.length > 0 ? (
          <>
            <div className="mx-1 my-1.5 h-px bg-border" />
            <h2
              className={cn(
                'mx-1.5 my-1 text-xs font-semibold tracking-[0.06em] text-muted uppercase',
                !drawer && (collapsed ? 'sr-only' : 'max-lg:sr-only'),
              )}
            >
              Admin
            </h2>
            <ul className="flex flex-col gap-0.5">{adminItems.map(renderItem)}</ul>
          </>
        ) : null}
      </nav>
      {extra ? (
        <div className={cn(!drawer && (collapsed ? 'hidden' : 'max-lg:hidden'))}>{extra}</div>
      ) : null}
      {footer ? (
        <div
          className={cn(
            'mt-auto flex flex-col gap-1.5 border-t border-border px-1.5 pt-2.5 text-xs text-muted',
            !drawer && (collapsed ? 'hidden' : 'max-lg:hidden'),
          )}
        >
          {footer}
        </div>
      ) : null}
    </div>
  );
}
