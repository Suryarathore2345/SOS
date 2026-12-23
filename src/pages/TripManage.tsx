import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { useCurrentTrip } from '../lib/currentTrip';
import { useRole } from '../lib/useRole';
import { MembersPanel } from '../components/MembersPanel';
import { CategoriesPanel } from '../components/CategoriesPanel';
import { createInvite, fetchInvites, type Invite, type Role } from '../lib/repo';
import { formatDate } from '../lib/format';
import { btnGhost, btnPrimary, card, Field, inputCls, Segmented } from '../components/ui';

type CreatedInvite = { link: string; token: string; role: Role; maxUses: number };

function InvitesPanel({ tripId }: { tripId: string }) {
  const [invites, setInvites] = useState<Invite[] | undefined>(undefined);
  const [rev, setRev] = useState(0);
  const [creating, setCreating] = useState(false);
  const [role, setRole] = useState<Role>('member');
  const [maxUses, setMaxUses] = useState('10');
  const [justCreated, setJustCreated] = useState<CreatedInvite[]>([]);
  const [copied, setCopied] = useState<string | null>(null);
  const [error, setError] = useState('');
  const refresh = () => setRev(r => r + 1);

  useEffect(() => { fetchInvites(tripId).then(setInvites); }, [tripId, rev]);

  async function create() {
    setError('');
    try {
      const uses = parseInt(maxUses) || 10;
      const { token, link } = await createInvite(tripId, role, uses, null);
      setJustCreated(prev => [{ link, token, role, maxUses: uses }, ...prev]);
      setCreating(false);
      refresh();
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not create invite'); }
  }

  if (!invites) return null;
  const active = invites.filter(i => !i.is_revoked && i.used_count < i.max_uses && (!i.expires_at || new Date(i.expires_at) > new Date()));

  return (
    <div className="space-y-4">
      {creating ? (
        <div className={`${card} space-y-3`}>
          <p className="font-medium">New invite link</p>
          <Field label="Role for invited users">
            <Segmented label="Role" value={role} onChange={setRole} options={[{ value: 'member', label: 'Member' }, { value: 'read_only', label: 'Read-only' }]} />
          </Field>
          <Field label="Max uses">
            <input className={inputCls} type="number" min="1" max="100" value={maxUses} onChange={e => setMaxUses(e.target.value)} />
          </Field>
          {error && <p className="text-sm text-negative">{error}</p>}
          <div className="flex gap-2">
            <button type="button" className={btnPrimary} onClick={create}>Create link</button>
            <button type="button" className={btnGhost} onClick={() => setCreating(false)}>Cancel</button>
          </div>
        </div>
      ) : (
        <button type="button" className={btnPrimary} onClick={() => setCreating(true)}>Create invite link</button>
      )}

      {justCreated.map(inv => <NewInviteCard key={inv.token} invite={inv} copied={copied} setCopied={setCopied} />)}

      {active.length === 0 && justCreated.length === 0 && !creating && <p className="text-ink-muted text-sm">No active invites. Create one to let people join this trip.</p>}
      {active.length > 0 && (
        <div>
          <h3 className="mb-2 text-sm font-semibold text-ink-muted">Active invites</h3>
          <ul className="space-y-3">{active.map(inv => (
            <li key={inv.id} className={card}>
              <p className="font-medium">Invite &middot; {inv.role === 'read_only' ? 'Read-only' : 'Member'}</p>
              <p className="text-sm text-ink-muted">Used {inv.used_count}/{inv.max_uses}{inv.expires_at ? ` \u00b7 Expires ${formatDate(inv.expires_at)}` : ''}</p>
            </li>
          ))}</ul>
        </div>
      )}
    </div>
  );
}

function NewInviteCard({ invite, copied, setCopied }: { invite: CreatedInvite; copied: string | null; setCopied: (id: string | null) => void }) {
  const isCopied = copied === invite.token;
  const [showQr, setShowQr] = useState(true);

  async function copy() {
    try { await navigator.clipboard.writeText(invite.link); setCopied(invite.token); setTimeout(() => setCopied(null), 2000); } catch { /* ignore */ }
  }

  return (
    <div className={`${card} border-2 border-accent`}>
      <p className="font-medium">New invite created &middot; {invite.role === 'read_only' ? 'Read-only' : 'Member'}</p>
      <p className="mt-1 text-sm text-ink-muted">Share this link. It allows up to {invite.maxUses} people to join.</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" className={btnPrimary} onClick={copy}>{isCopied ? 'Copied!' : 'Copy link'}</button>
        <button type="button" className={btnGhost} onClick={() => setShowQr(!showQr)}>{showQr ? 'Hide QR' : 'Show QR'}</button>
      </div>
      {showQr && (
        <div className="mt-3 flex justify-center rounded-xl bg-white p-4">
          <QRCodeSVG value={invite.link} size={180} />
        </div>
      )}
    </div>
  );
}

export function TripManagePage() {
  const { trip } = useCurrentTrip();
  const { role, memberId: myMemberId } = useRole(trip?.id);
  const isOrganizer = role === 'organizer';
  const tabs = isOrganizer ? (['members', 'categories', 'invites'] as const) : (['members', 'categories'] as const);
  const [tab, setTab] = useState<'members' | 'categories' | 'invites'>('members');
  if (trip === undefined) return null;
  if (trip === null) return <Navigate to="/trips" replace />;
  return (
    <section>
      <div className="flex items-center justify-between gap-3">
        <h1 className="truncate text-2xl font-semibold tracking-tight">{trip.name}</h1>
        {isOrganizer && <Link to={`/trips/${trip.id}/edit`} className="shrink-0 text-sm underline">Edit trip</Link>}
      </div>
      <div role="tablist" className={`mt-4 grid rounded-xl bg-surface-2 p-1`} style={{ gridTemplateColumns: `repeat(${tabs.length}, 1fr)` }}>
        {tabs.map((k) => (
          <button key={k} role="tab" aria-selected={tab === k} type="button" onClick={() => setTab(k)}
            className={`h-10 rounded-lg text-sm font-medium ${tab === k ? 'bg-surface shadow-sm' : 'text-ink-muted'}`}>
            {k === 'members' ? 'Members' : k === 'categories' ? 'Categories' : 'Invites'}
          </button>
        ))}
      </div>
      <div className="mt-4">
        {tab === 'members' && <MembersPanel tripId={trip.id} isOrganizer={isOrganizer} myMemberId={myMemberId} />}
        {tab === 'categories' && <CategoriesPanel tripId={trip.id} />}
        {tab === 'invites' && isOrganizer && <InvitesPanel tripId={trip.id} />}
      </div>
    </section>
  );
}
