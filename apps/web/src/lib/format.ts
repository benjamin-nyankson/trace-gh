import { REPORT_CATEGORIES, type ReportSignalLabel } from '@tracegh/constants';

/** Every time in TraceGH is shown in Ghana time (GMT, no daylight saving). */
export const TIME_ZONE = 'Africa/Accra';

export function formatTime(iso: string | Date): string {
  return new Date(iso).toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: TIME_ZONE,
  });
}

export function formatDate(iso: string | Date, withYear = false): string {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    ...(withYear ? { year: 'numeric' } : {}),
    timeZone: TIME_ZONE,
  });
}

export function formatDateTime(iso: string | Date): string {
  return `${formatDate(iso)}, ${formatTime(iso)}`;
}

/** "14:02" today, "Yesterday", otherwise "12 Dec". */
export function formatShort(iso: string | Date, now: Date = new Date()): string {
  const day = (d: Date): string => d.toLocaleDateString('en-CA', { timeZone: TIME_ZONE });
  const d = new Date(iso);
  if (day(d) === day(now)) return formatTime(d);
  const yesterday = new Date(now.getTime() - 86_400_000);
  if (day(d) === day(yesterday)) return 'Yesterday';
  return formatDate(d);
}

/** Group heading for a list of dated items: "Today", "Yesterday", otherwise "12 Dec 2026". */
export function dayHeading(iso: string | Date, now: Date = new Date()): string {
  const short = formatShort(iso, now);
  if (short === 'Yesterday') return short;
  return /^\d{2}:\d{2}$/.test(short) ? 'Today' : formatDate(iso, true);
}

/** "just now", "6 min ago", "2 h ago", "3 days ago". */
export function timeAgo(iso: string | Date, now: number = Date.now()): string {
  const seconds = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (seconds < 45) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${String(minutes)} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${String(hours)} h ago`;
  const days = Math.round(hours / 24);
  return `${String(days)} day${days === 1 ? '' : 's'} ago`;
}

/** Remaining time until `iso`: "52 min left", "1 h 05 min left", "Ended". */
export function timeLeft(iso: string | Date, now: number = Date.now()): string {
  const ms = new Date(iso).getTime() - now;
  if (ms <= 0) return 'Ended';
  const minutes = Math.ceil(ms / 60_000);
  if (minutes < 60) return `${String(minutes)} min left`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${String(h)} h left` : `${String(h)} h ${String(m).padStart(2, '0')} min left`;
}

export function durationLabel(minutes: number): string {
  if (minutes < 60) return `${String(minutes)} min`;
  const hours = minutes / 60;
  return `${String(hours)} hour${hours === 1 ? '' : 's'}`;
}

export function scopeLabel(historyEnabled: boolean): string {
  return historyEnabled ? 'Live + history' : 'Live only';
}

export function formatCount(n: number): string {
  return n.toLocaleString('en-GB');
}

const CATEGORY_LABELS = new Map<string, string>(REPORT_CATEGORIES.map((c) => [c.code, c.label]));

export function categoryLabel(code: string): string {
  return CATEGORY_LABELS.get(code) ?? code;
}

export const SIGNAL_TEXT: Record<ReportSignalLabel, string> = {
  NO_REPORTS: 'No reports',
  LIMITED_REPORTS: 'Limited reports',
  MULTIPLE_MODERATED_REPORTS: 'Multiple moderated reports',
  UNAVAILABLE: 'Unavailable',
};

/** "YYYY-MM" to "Nov 2026". */
export function formatMonth(month: string): string {
  const [y, m] = month.split('-').map(Number);
  if (!y || !m) return month;
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-GB', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}
