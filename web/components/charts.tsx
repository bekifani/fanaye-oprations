'use client';

import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

// Restrained palette from the design system. Hex values are used because SVG attributes do not resolve CSS variables.
// Askamar palette (design system §3). Forest is the primary data colour; gold is the accent.
export const CHART = { brand: '#0d3a2b', info: '#2f6b4f', success: '#2f6b4f', gold: '#b8913a', muted: '#5d6a63', grid: 'rgba(228,222,209,0.9)' };

const tooltipStyle = {
  background: '#ffffff',
  border: '1px solid #e4ded1',
  borderRadius: 12,
  fontSize: 13,
  color: '#13201a',
  boxShadow: '0 24px 50px -28px rgba(13,58,43,0.35)',
};

export function ProjectComparisonChart({ rows }: { rows: Array<{ name: string; kpi: number | null; checklist: number | null }> }) {
  if (rows.length === 0) return null;
  const data = rows.map((r) => ({ name: r.name, 'KPI achievement': r.kpi ?? 0, 'Checklist completion': r.checklist ?? 0 }));
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
        <CartesianGrid stroke={CHART.grid} vertical={false} />
        <XAxis dataKey="name" tick={{ fontSize: 12, fill: CHART.muted }} axisLine={false} tickLine={false} />
        <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: CHART.muted }} axisLine={false} tickLine={false} unit="%" />
        <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'rgba(160,160,150,0.08)' }} formatter={(v: number) => `${v}%`} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="KPI achievement" fill={CHART.brand} radius={[6, 6, 0, 0]} />
        <Bar dataKey="Checklist completion" fill={CHART.gold} radius={[6, 6, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function TrendChart({ data, label = 'Weighted KPI' }: { data: Array<{ week: string; weighted: number | null }>; label?: string }) {
  const rows = data.map((d) => ({ week: d.week.slice(5), value: d.weighted ?? 0 }));
  return (
    <ResponsiveContainer width="100%" height={220}>
      <AreaChart data={rows} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
        <defs>
          <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={CHART.gold} stopOpacity={0.3} />
            <stop offset="100%" stopColor={CHART.gold} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke={CHART.grid} vertical={false} />
        <XAxis dataKey="week" tick={{ fontSize: 12, fill: CHART.muted }} axisLine={false} tickLine={false} />
        <YAxis domain={[0, 'auto']} tick={{ fontSize: 12, fill: CHART.muted }} axisLine={false} tickLine={false} />
        <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => [`${v}%`, label]} labelFormatter={(l) => `Week of ${l}`} />
        <Area type="monotone" dataKey="value" stroke={CHART.gold} strokeWidth={2} fill="url(#trendFill)" />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function RankingChart({ rows }: { rows: Array<{ name: string; value: number }> }) {
  if (rows.length === 0) return null;
  const height = Math.max(180, rows.length * 34);
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }}>
        <CartesianGrid stroke={CHART.grid} horizontal={false} />
        <XAxis type="number" domain={[0, 'auto']} tick={{ fontSize: 12, fill: CHART.muted }} axisLine={false} tickLine={false} unit="%" />
        <YAxis type="category" dataKey="name" width={130} tick={{ fontSize: 12, fill: 'var(--text-2)' }} axisLine={false} tickLine={false} />
        <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => `${v}%`} />
        <Bar dataKey="value" fill={CHART.brand} radius={[0, 6, 6, 0]} barSize={16} />
      </BarChart>
    </ResponsiveContainer>
  );
}
