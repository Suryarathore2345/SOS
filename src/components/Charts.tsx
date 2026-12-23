import { Bar, BarChart, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

const tip = { background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 12, color: 'var(--ink)' };

export function HBar({ data, money, label }: { data: { name: string; value: number; color?: string }[]; money: (n: number) => string; label: string }) {
  return (
    <div style={{ height: Math.max(120, data.length * 44 + 16) }} role="img" aria-label={label}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ left: 0, right: 76, top: 4, bottom: 4 }}>
          <XAxis type="number" hide />
          <YAxis type="category" dataKey="name" width={92} tickLine={false} axisLine={false} tick={{ fill: 'var(--ink)', fontSize: 13 }} />
          <Bar dataKey="value" radius={6} barSize={18} isAnimationActive={false}>
            {data.map((d, i) => <Cell key={i} fill={d.color ?? 'var(--accent)'} />)}
            <LabelList dataKey="value" position="right" formatter={(v: unknown) => money(Number(v))} style={{ fill: 'var(--ink)', fontSize: 12 }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function DailyBars({ data, money, label }: { data: { label: string; value: number }[]; money: (n: number) => string; label: string }) {
  return (
    <div style={{ height: 220 }} role="img" aria-label={label}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ left: 0, right: 0, top: 20, bottom: 0 }}>
          <XAxis dataKey="label" tickLine={false} axisLine={false} interval="preserveStartEnd" tick={{ fill: 'var(--ink-muted)', fontSize: 11 }} />
          <YAxis hide />
          <Tooltip contentStyle={tip} cursor={{ fill: 'var(--surface-2)' }} formatter={(v: unknown) => money(Number(v))} labelStyle={{ color: 'var(--ink)' }} />
          <Bar dataKey="value" fill="var(--accent)" radius={[6, 6, 0, 0]} isAnimationActive={false}>
            {data.length <= 7 && <LabelList dataKey="value" position="top" formatter={(v: unknown) => (Number(v) ? money(Number(v)) : '')} style={{ fill: 'var(--ink)', fontSize: 11 }} />}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
