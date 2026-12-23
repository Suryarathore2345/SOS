import { useEffect, useState, type FormEvent } from 'react';
import { addMember, updateMember, fetchMembers, type TripMember, type Role, type MemberInput } from '../lib/repo';
import { initials } from '../lib/format';
import { btnGhost, btnPrimary, card, Field, inputCls } from './ui';

const ROLE_LABEL: Record<Role, string> = { organizer: 'Organizer', member: 'Member', read_only: 'Read-only' };

function MemberForm({ tripId, member, onDone, showRole = true }: { tripId: string; member?: TripMember; onDone: () => void; showRole?: boolean }) {
  const [v, setV] = useState({ full_name: member?.full_name ?? '', email: member?.email ?? '', phone: member?.phone ?? '', role: member?.role ?? ('member' as Role) });
  const [error, setError] = useState('');
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!v.full_name.trim()) return setError('Enter the member\u2019s name');
    try {
      const base = { full_name: v.full_name.trim(), email: v.email.trim(), phone: v.phone.trim() };
      const data: Partial<MemberInput> = showRole ? { ...base, role: v.role } : base;
      if (member) await updateMember(member.id, data); else await addMember(tripId, { ...base, role: v.role });
      onDone();
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not save'); }
  }
  return (
    <form onSubmit={submit} className={`${card} space-y-3`} noValidate>
      <Field label="Full name" error={error}><input className={inputCls} value={v.full_name} onChange={(e) => setV({ ...v, full_name: e.target.value })} /></Field>
      <Field label="Email (optional)"><input type="email" className={inputCls} value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} /></Field>
      <Field label="Phone (optional)"><input type="tel" className={inputCls} value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} /></Field>
      {showRole && <Field label="Role"><select className={inputCls} value={v.role} onChange={(e) => setV({ ...v, role: e.target.value as Role })}>{(Object.keys(ROLE_LABEL) as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select></Field>}
      <div className="flex gap-2"><button type="submit" className={btnPrimary}>{member ? 'Save' : 'Add member'}</button><button type="button" className={btnGhost} onClick={onDone}>Cancel</button></div>
    </form>
  );
}

export function MembersPanel({ tripId, isOrganizer = true, myMemberId }: { tripId: string; isOrganizer?: boolean; myMemberId?: string | null }) {
  const [members, setMembers] = useState<TripMember[] | undefined>(undefined);
  const [editing, setEditing] = useState<TripMember | 'new' | null>(null);
  const [error, setError] = useState('');
  const [rev, setRev] = useState(0);
  const refresh = () => setRev(r => r + 1);

  useEffect(() => { fetchMembers(tripId).then(setMembers); }, [tripId, rev]);

  if (!members) return null;
  const sorted = [...members].sort((a, b) => a.created_at.localeCompare(b.created_at));
  const act = async (m: TripMember) => {
    setError('');
    try { await updateMember(m.id, { status: m.status === 'active' ? 'archived' : 'active' }); refresh(); } catch (e) { setError(e instanceof Error ? e.message : 'Could not update'); }
  };
  const Row = ({ m }: { m: TripMember }) => {
    const isMe = m.id === myMemberId;
    const canEditRow = isOrganizer || isMe;
    return (
      <li className={`${card} flex items-center gap-3 ${m.status === 'archived' ? 'opacity-70' : ''} ${isMe ? 'ring-1 ring-primary/30' : ''}`}>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-2 text-sm font-semibold">{initials(m.full_name)}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{m.full_name}{isMe ? ' (you)' : ''}</p>
          <p className="truncate text-sm text-ink-muted">{[ROLE_LABEL[m.role], m.email, m.phone].filter(Boolean).join(' \u00b7 ')}</p>
        </div>
        {canEditRow && <button type="button" className={btnGhost} onClick={() => setEditing(m)}>Edit</button>}
        {isOrganizer && <button type="button" className={btnGhost} onClick={() => act(m)}>{m.status === 'active' ? 'Archive' : 'Restore'}</button>}
      </li>
    );
  };
  return (
    <div className="space-y-3">
      {editing ? <MemberForm key={editing === 'new' ? 'new' : editing.id} tripId={tripId} member={editing === 'new' ? undefined : editing} showRole={isOrganizer} onDone={() => { setEditing(null); refresh(); }} />
        : isOrganizer && <button type="button" className={btnPrimary} onClick={() => setEditing('new')}>Add member</button>}
      {error && <p role="alert" className="text-sm text-negative">{error}</p>}
      <ul className="space-y-3">{sorted.filter((m) => m.status === 'active').map((m) => <Row key={m.id} m={m} />)}</ul>
      {sorted.some((m) => m.status === 'archived') && (<>
        <h2 className="pt-2 text-sm font-semibold text-ink-muted">Archived members</h2>
        <ul className="space-y-3">{sorted.filter((m) => m.status === 'archived').map((m) => <Row key={m.id} m={m} />)}</ul>
      </>)}
    </div>
  );
}
