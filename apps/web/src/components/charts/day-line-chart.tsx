'use client';

import type { ReactNode } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatCount, formatDate } from '@/lib/format';

export interface DayCount {
  day: string;
  count: number;
}

/**
 * Daily totals as a line with a soft fill. The chart is hidden from screen readers; a visually
 * hidden table carries the same numbers.
 */
export function DayLineChart({
  data,
  label,
}: {
  data: readonly DayCount[];
  label: string;
}): ReactNode {
  const rows = data.map((d) => ({ ...d, name: formatDate(`${d.day}T12:00:00Z`) }));
  return (
    <figure className="grid gap-2">
      <div className="h-56 w-full" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            accessibilityLayer={false}
            data={rows}
            margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
          >
            <defs>
              <linearGradient id="day-line-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--accent-fg)" stopOpacity={0.28} />
                <stop offset="100%" stopColor="var(--accent-fg)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="var(--border)" vertical={false} />
            <XAxis
              dataKey="name"
              tick={{ fill: 'var(--muted)', fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              interval="preserveStartEnd"
              minTickGap={24}
            />
            <YAxis
              tick={{ fill: 'var(--muted)', fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              width={40}
              allowDecimals={false}
              tickFormatter={(v: number) => formatCount(v)}
            />
            <Tooltip
              cursor={{ stroke: 'var(--border-strong)' }}
              contentStyle={{
                background: 'var(--surface)',
                border: '1px solid var(--border)',
                borderRadius: 6,
                color: 'var(--text)',
              }}
              formatter={(v) => [formatCount(Number(v)), 'Lookups']}
            />
            <Area
              type="linear"
              dataKey="count"
              stroke="var(--accent-fg)"
              strokeWidth={2}
              fill="url(#day-line-fill)"
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="sr-only">
        <table>
          <caption>{label}</caption>
          <thead>
            <tr>
              <th scope="col">Day</th>
              <th scope="col">Count</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.day}>
                <td>{r.name}</td>
                <td>{r.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </figcaption>
    </figure>
  );
}
