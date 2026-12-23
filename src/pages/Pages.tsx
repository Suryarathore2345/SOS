import { formatINR } from '../lib/money';

export function Placeholder({ title, phase, note }: { title: string; phase: string; note: string }) {
  return (
    <section>
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <div className="mt-4 rounded-2xl border border-line bg-surface p-5">
        <p className="font-medium">Coming in {phase}</p>
        <p className="mt-1 text-sm text-ink-muted">{note}</p>
      </div>
    </section>
  );
}

const palette = [
  ['Snow White', 'bg-snow', '#F8FBFF'], ['Ice Blue', 'bg-ice', '#E5F1FA'], ['Glacier Blue', 'bg-glacier', '#B8D8ED'],
  ['Mountain Navy', 'bg-navy', '#17324D'], ['Deep Slate', 'bg-deep-slate', '#30475E'], ['Alpine Teal', 'bg-alpine', '#4B8F91'], ['Pine Green', 'bg-pine', '#47745E'],
] as const;

export function Design() {
  return (
    <section>
      <h1 className="text-2xl font-semibold tracking-tight">Colours and theme</h1>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {palette.map(([name, cls, hex]) => (
          <div key={name} className="overflow-hidden rounded-2xl border border-line bg-surface">
            <div className={`h-14 ${cls}`} />
            <div className="p-3 text-sm"><p className="font-medium">{name}</p><p className="text-ink-muted">{hex}</p></div>
          </div>
        ))}
      </div>
      <h2 className="mt-8 text-lg font-semibold">Money states</h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-line bg-surface p-4"><p className="text-sm text-ink-muted">Gets back</p><p className="text-xl font-semibold tabular-nums text-positive">{formatINR(12500000)}</p></div>
        <div className="rounded-2xl border border-line bg-surface p-4"><p className="text-sm text-ink-muted">Owes</p><p className="text-xl font-semibold tabular-nums text-negative">{formatINR(-125050)}</p></div>
        <div className="rounded-2xl border border-line bg-surface p-4"><p className="text-sm text-ink-muted">Pending</p><p className="text-xl font-semibold tabular-nums text-pending">{formatINR(45000)}</p></div>
      </div>
      <p className="mt-3 text-sm text-ink-muted">These amounts only show the formatting. They are not trip data.</p>
    </section>
  );
}
