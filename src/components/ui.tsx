import type { ReactNode } from 'react';
export const inputCls = 'h-12 w-full rounded-xl border border-line bg-surface px-3 text-base text-ink placeholder:text-ink-muted/70';
export const btnPrimary = 'inline-flex h-12 items-center justify-center rounded-xl bg-primary px-5 font-medium text-on-primary';
export const btnGhost = 'inline-flex h-11 items-center justify-center rounded-xl border border-line px-4 text-sm font-medium text-ink hover:bg-surface-2';
export const card = 'rounded-2xl border border-line bg-surface p-4';

export function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium">{label}</span>
      {children}
      {hint && !error && <span className="mt-1 block text-sm text-ink-muted">{hint}</span>}
      {error && <span role="alert" className="mt-1 block text-sm text-negative">{error}</span>}
    </label>
  );
}

export function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid auto-cols-fr grid-flow-col rounded-xl bg-surface-2 p-1">
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)}
          className={`h-11 rounded-lg text-sm font-medium ${value === o.value ? 'bg-surface shadow-sm' : 'text-ink-muted'}`}>{o.label}</button>
      ))}
    </div>
  );
}
