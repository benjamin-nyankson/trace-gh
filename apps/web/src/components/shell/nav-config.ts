import {
  ChartColumn,
  Flag,
  FlaskConical,
  Gavel,
  History,
  LayoutGrid,
  Radio,
  ScrollText,
  Search,
  Settings,
  Shield,
  Smartphone,
  type LucideIcon,
} from 'lucide-react';
import type { Role } from '@tracegh/constants';

export interface NavItem {
  id: string;
  label: string;
  href: string;
  icon: LucideIcon;
}

/** Main navigation, in the order of the approved designs. Routes are built in later phases. */
export const MAIN_NAV: readonly NavItem[] = [
  { id: 'overview', label: 'Overview', href: '/overview', icon: LayoutGrid },
  { id: 'phone-lookup', label: 'Phone Lookup', href: '/lookup', icon: Search },
  { id: 'live-tracking', label: 'Live Tracking', href: '/live', icon: Radio },
  { id: 'devices', label: 'My Devices', href: '/devices', icon: Smartphone },
  { id: 'location-history', label: 'Location History', href: '/history', icon: History },
  { id: 'fraud', label: 'Fraud Intelligence', href: '/fraud', icon: Shield },
  { id: 'telecom-lab', label: 'Telecom Lab', href: '/lab', icon: FlaskConical },
  { id: 'reports', label: 'Reports', href: '/reports', icon: Flag },
  { id: 'settings', label: 'Settings', href: '/settings', icon: Settings },
];

const MODERATION: NavItem = {
  id: 'moderation',
  label: 'Moderation',
  href: '/admin/moderation',
  icon: Gavel,
};
const AUDIT: NavItem = {
  id: 'audit-logs',
  label: 'Audit logs',
  href: '/admin/audit',
  icon: ScrollText,
};
const ADMIN_OVERVIEW: NavItem = {
  id: 'admin-overview',
  label: 'Admin overview',
  href: '/admin',
  icon: ChartColumn,
};

/**
 * Admin section per role (approved screens 20–22): moderators see Moderation only;
 * admins see all three; users see none. The server still enforces every permission.
 */
export function adminNavFor(role: Role): readonly NavItem[] {
  if (role === 'ADMIN') return [MODERATION, AUDIT, ADMIN_OVERVIEW];
  if (role === 'MODERATOR') return [MODERATION];
  return [];
}

/** The nav item whose route best matches the path (longest prefix wins). */
export function activeNavId(pathname: string, items: readonly NavItem[]): string | undefined {
  let best: NavItem | undefined;
  for (const it of items) {
    const match = pathname === it.href || pathname.startsWith(`${it.href}/`);
    if (match && (!best || it.href.length > best.href.length)) best = it;
  }
  return best?.id;
}
