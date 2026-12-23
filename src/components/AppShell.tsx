import { NavLink, Link, Outlet, useLocation } from 'react-router-dom';
import { ChartColumn, Handshake, LayoutDashboard, Mountain, Plus, Receipt, type LucideIcon } from 'lucide-react';
import { ThemeToggle } from './ThemeToggle';
import { PwaStatus } from './PwaStatus';
import { TripPill } from './TripPill';
import { useAuth } from '../lib/auth';
import { useRole } from '../lib/useRole';
import { useCurrentTrip } from '../lib/currentTrip';

const nav: { to: string; label: string; Icon: LucideIcon; end?: boolean }[] = [
  { to: '/', label: 'Home', Icon: LayoutDashboard, end: true },
  { to: '/history', label: 'History', Icon: Receipt },
  { to: '/settle', label: 'Settle', Icon: Handshake },
  { to: '/reports', label: 'Reports', Icon: ChartColumn },
  { to: '/trips', label: 'Trips', Icon: Mountain },
];
const mark = `${import.meta.env.BASE_URL}logo-mark.png`;

function ProfileAvatar({ user, size }: { user: { user_metadata?: Record<string, unknown>; email?: string }; size: number }) {
  const meta = user.user_metadata ?? {};
  const avatar = (meta.avatar_url ?? meta.picture ?? '') as string;
  const name = (meta.full_name ?? meta.name ?? user.email ?? '') as string;
  const initials = name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase() || '?';
  if (avatar) return <img src={avatar} alt="" style={{ width: size, height: size }} className="rounded-full" referrerPolicy="no-referrer" />;
  return (
    <span style={{ width: size, height: size, fontSize: size * 0.4 }} className="inline-flex items-center justify-center rounded-full bg-primary/10 font-semibold text-primary">
      {initials}
    </span>
  );
}

function Brand() {
  return (
    <Link to="/" className="flex items-center gap-3">
      <img src={mark} alt="" width={36} height={36} className="h-9 w-9 rounded-full" />
      <span className="text-lg font-semibold tracking-tight">SOS</span>
    </Link>
  );
}

export function AppShell() {
  const onAdd = /^\/(add|received|payout|expense)/.test(useLocation().pathname);
  const { user } = useAuth();
  const { trip } = useCurrentTrip();
  const { role } = useRole(trip?.id);
  const canAddExpense = role === 'organizer' || role === 'member';
  return (
    <div className="min-h-dvh md:pl-64">
      <PwaStatus />
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-line bg-surface p-4 md:flex">
        <Brand />
        <div className="mt-4"><TripPill /></div>
        <nav className="mt-6 flex flex-col gap-1" aria-label="Main">
          {nav.map(({ to, label, Icon, end }) => (
            <NavLink key={to} to={to} end={end}
              className={({ isActive }) => `flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium ${isActive ? 'bg-primary text-on-primary' : 'text-ink-muted hover:bg-surface-2'}`}>
              <Icon size={20} aria-hidden /> {label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto space-y-2">
          {user && (
            <Link to="/profile" className="flex h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-ink-muted hover:bg-surface-2">
              <ProfileAvatar user={user} size={20} /> Profile
            </Link>
          )}
          <ThemeToggle />
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-surface px-4 pb-2 pt-[calc(env(safe-area-inset-top)+0.5rem)] md:hidden">
        <Brand /><TripPill />
        <div className="flex items-center gap-2">
          <ThemeToggle />
          {user && <Link to="/profile"><ProfileAvatar user={user} size={28} /></Link>}
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 pt-4 pb-[calc(10rem+env(safe-area-inset-bottom))] md:px-8 md:pt-8 md:pb-28">
        <Outlet />
      </main>

      {/* Add Expense: fixed on every major screen, sits above the bottom nav, content has matching bottom padding */}
      {!onAdd && canAddExpense && (
        <Link to="/add" aria-label="Add expense"
          className="fixed right-4 z-30 inline-flex h-14 items-center justify-center gap-2 rounded-2xl bg-primary px-5 font-medium text-on-primary shadow-lg bottom-[calc(4rem+env(safe-area-inset-bottom)+0.75rem)] md:bottom-6 md:right-8">
          <Plus size={22} aria-hidden /> <span className="hidden sm:inline">Add expense</span>
        </Link>
      )}

      {/* Mobile bottom navigation */}
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden">
        {nav.map(({ to, label, Icon, end }) => (
          <NavLink key={to} to={to} end={end}
            className={({ isActive }) => `flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium ${isActive ? 'text-ink' : 'text-ink-muted'}`}>
            {({ isActive }) => (<>
              <span className={`flex h-7 w-12 items-center justify-center rounded-full ${isActive ? 'bg-surface-2' : ''}`}><Icon size={20} aria-hidden /></span>
              {label}
            </>)}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
