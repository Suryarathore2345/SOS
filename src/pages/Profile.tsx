import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut, Mail, User, ChevronLeft } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { fetchProfile, type Profile } from '../lib/repo';
import { supabase } from '../lib/supabase';

export function ProfilePage() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [memberName, setMemberName] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    Promise.resolve(fetchProfile(user.id)).then(p => setProfile(p)).catch(() => {});
    supabase.from('trip_members').select('full_name').eq('user_id', user.id).limit(1)
      .then(({ data }) => { if (data?.[0]) setMemberName(data[0].full_name); });

  }, [user?.id]);

  if (!user) return null;

  const meta = user.user_metadata ?? {};
  const name = memberName || profile?.full_name || meta.full_name || meta.name || '';
  const avatar = profile?.avatar_url || meta.avatar_url || meta.picture || '';
  const email = user.email ?? '';
  const provider = user.app_metadata?.provider ?? 'email';
  const createdAt = new Date(user.created_at).toLocaleDateString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric',
  });

  const handleSignOut = async () => {
    setSigningOut(true);
    await signOut();
  };

  return (
    <div className="mx-auto max-w-md space-y-6">
      <button onClick={() => navigate(-1)} className="flex items-center gap-1 text-sm text-ink-muted hover:text-ink">
        <ChevronLeft size={18} /> Back
      </button>

      <div className="flex flex-col items-center gap-4 rounded-2xl border border-line bg-surface p-6">
        {avatar ? (
          <img src={avatar} alt="" className="h-20 w-20 rounded-full border-2 border-line" referrerPolicy="no-referrer" />
        ) : (
          <div className="flex h-20 w-20 items-center justify-center rounded-full bg-primary/10 text-primary">
            <User size={36} />
          </div>
        )}
        {name && <h1 className="text-xl font-semibold text-ink">{name}</h1>}
      </div>

      <div className="space-y-3 rounded-2xl border border-line bg-surface p-4">
        <div className="flex items-center gap-3">
          <Mail size={18} className="shrink-0 text-ink-muted" />
          <div>
            <p className="text-xs text-ink-muted">Email</p>
            <p className="text-sm text-ink">{email}</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <User size={18} className="shrink-0 text-ink-muted" />
          <div>
            <p className="text-xs text-ink-muted">Sign-in method</p>
            <p className="text-sm capitalize text-ink">{provider}</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <User size={18} className="shrink-0 text-ink-muted" />
          <div>
            <p className="text-xs text-ink-muted">Member since</p>
            <p className="text-sm text-ink">{createdAt}</p>
          </div>
        </div>
      </div>

      <button
        onClick={handleSignOut}
        disabled={signingOut}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-red-200 bg-red-50 text-sm font-medium text-red-600 hover:bg-red-100 disabled:opacity-50 dark:border-red-900 dark:bg-red-950 dark:text-red-400 dark:hover:bg-red-900"
      >
        <LogOut size={18} />
        {signingOut ? 'Signing out…' : 'Sign out'}
      </button>
    </div>
  );
}
