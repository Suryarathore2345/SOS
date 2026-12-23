import { useEffect, useState, type FormEvent } from 'react';
import { addCategory, updateCategory, fetchCategories, type Category } from '../lib/repo';
import { CATEGORY_COLORS, CATEGORY_ICONS, CategoryIcon } from '../lib/icons';
import { btnGhost, btnPrimary, card, Field, inputCls } from './ui';

function CategoryForm({ tripId, category, onDone }: { tripId: string; category?: Category; onDone: () => void }) {
  const [v, setV] = useState({ name: category?.name ?? '', icon: category?.icon ?? 'tag', color: category?.color ?? CATEGORY_COLORS[0]!, description: category?.description ?? '' });
  const [error, setError] = useState('');
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!v.name.trim()) return setError('Give the category a name');
    const data = { ...v, name: v.name.trim(), description: v.description.trim() };
    if (category) await updateCategory(category.id, data); else await addCategory(tripId, data);
    onDone();
  }
  return (
    <form onSubmit={submit} className={`${card} space-y-3`} noValidate>
      <Field label="Name" error={error}><input className={inputCls} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></Field>
      <div>
        <p className="mb-1 text-sm font-medium">Icon</p>
        <div className="flex flex-wrap gap-2">{Object.keys(CATEGORY_ICONS).map((k) => (
          <button key={k} type="button" aria-label={k} aria-pressed={v.icon === k} onClick={() => setV({ ...v, icon: k })}
            className={`rounded-xl p-1 ${v.icon === k ? 'ring-2 ring-accent' : ''}`}><CategoryIcon name={k} color={v.color} /></button>
        ))}</div>
      </div>
      <div>
        <p className="mb-1 text-sm font-medium">Colour</p>
        <div className="flex flex-wrap gap-2">{CATEGORY_COLORS.map((c) => (
          <button key={c} type="button" aria-label={`Colour ${c}`} aria-pressed={v.color === c} onClick={() => setV({ ...v, color: c })}
            className={`h-10 w-10 rounded-full ${v.color === c ? 'ring-2 ring-accent ring-offset-2 ring-offset-surface' : ''}`} style={{ background: c }} />
        ))}</div>
      </div>
      <Field label="Description (optional)"><input className={inputCls} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} /></Field>
      <div className="flex gap-2"><button type="submit" className={btnPrimary}>{category ? 'Save category' : 'Add category'}</button><button type="button" className={btnGhost} onClick={onDone}>Cancel</button></div>
    </form>
  );
}

export function CategoriesPanel({ tripId }: { tripId: string }) {
  const [cats, setCats] = useState<Category[] | undefined>(undefined);
  const [editing, setEditing] = useState<Category | 'new' | null>(null);
  const [rev, setRev] = useState(0);
  const refresh = () => setRev(r => r + 1);

  useEffect(() => { fetchCategories(tripId).then(setCats); }, [tripId, rev]);

  if (!cats) return null;
  const sorted = [...cats].sort((a, b) => a.created_at.localeCompare(b.created_at));
  const Row = ({ c }: { c: Category }) => (
    <li className={`${card} flex items-center gap-3 ${c.is_archived ? 'opacity-70' : ''}`}>
      <CategoryIcon name={c.icon} color={c.color} />
      <div className="min-w-0 flex-1"><p className="truncate font-medium">{c.name}</p>{c.description && <p className="truncate text-sm text-ink-muted">{c.description}</p>}</div>
      <button type="button" className={btnGhost} onClick={() => setEditing(c)}>Edit</button>
      <button type="button" className={btnGhost} onClick={async () => { await updateCategory(c.id, { is_archived: !c.is_archived }); refresh(); }}>{c.is_archived ? 'Restore' : 'Archive'}</button>
    </li>
  );
  return (
    <div className="space-y-3">
      {editing ? <CategoryForm key={editing === 'new' ? 'new' : editing.id} tripId={tripId} category={editing === 'new' ? undefined : editing} onDone={() => { setEditing(null); refresh(); }} />
        : <button type="button" className={btnPrimary} onClick={() => setEditing('new')}>Add category</button>}
      <ul className="space-y-3">{sorted.filter((c) => !c.is_archived).map((c) => <Row key={c.id} c={c} />)}</ul>
      {sorted.some((c) => c.is_archived) && (<>
        <h2 className="pt-2 text-sm font-semibold text-ink-muted">Archived categories</h2>
        <ul className="space-y-3">{sorted.filter((c) => c.is_archived).map((c) => <Row key={c.id} c={c} />)}</ul>
      </>)}
      <p className="text-sm text-ink-muted">Archived categories stay on past expenses with their original names.</p>
    </div>
  );
}
