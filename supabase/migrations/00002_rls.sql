-- Phase 6: Row-Level Security
-- All financial writes go through security-definer RPCs; RLS only allows reads for trip members.

-- helper: is the current user a member of this trip?
create or replace function public.is_trip_member(p_trip_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.trip_members
    where trip_id = p_trip_id and user_id = auth.uid() and status = 'active'
  );
$$;

-- helper: is the current user an organizer of this trip?
create or replace function public.is_trip_organizer(p_trip_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.trip_members
    where trip_id = p_trip_id and user_id = auth.uid() and role = 'organizer' and status = 'active'
  );
$$;

-- ── profiles ──────────────────────────────────────────────────────────────────
alter table public.profiles enable row level security;
create policy "Users can read own profile"   on public.profiles for select using (id = auth.uid());
create policy "Users can update own profile" on public.profiles for update using (id = auth.uid());
-- insert handled by trigger; no direct insert policy needed
create policy "Users can read co-members profiles" on public.profiles for select using (
  id in (
    select tm2.user_id from public.trip_members tm1
    join public.trip_members tm2 on tm1.trip_id = tm2.trip_id
    where tm1.user_id = auth.uid() and tm2.user_id is not null
  )
);

-- ── trips ─────────────────────────────────────────────────────────────────────
alter table public.trips enable row level security;
create policy "Trip members can read trips" on public.trips for select using (public.is_trip_member(id));
-- writes through RPCs only

-- ── trip_members ──────────────────────────────────────────────────────────────
alter table public.trip_members enable row level security;
create policy "Trip members can read members" on public.trip_members for select using (public.is_trip_member(trip_id));

-- ── categories ────────────────────────────────────────────────────────────────
alter table public.categories enable row level security;
create policy "Trip members can read categories" on public.categories for select using (public.is_trip_member(trip_id));

-- ── expenses ──────────────────────────────────────────────────────────────────
alter table public.expenses enable row level security;
create policy "Trip members can read expenses" on public.expenses for select using (public.is_trip_member(trip_id));

-- ── expense_payers ────────────────────────────────────────────────────────────
alter table public.expense_payers enable row level security;
create policy "Trip members can read expense payers" on public.expense_payers for select using (
  exists (select 1 from public.expenses e where e.id = expense_id and public.is_trip_member(e.trip_id))
);

-- ── expense_splits ────────────────────────────────────────────────────────────
alter table public.expense_splits enable row level security;
create policy "Trip members can read expense splits" on public.expense_splits for select using (
  exists (select 1 from public.expenses e where e.id = expense_id and public.is_trip_member(e.trip_id))
);

-- ── contributions ─────────────────────────────────────────────────────────────
alter table public.contributions enable row level security;
create policy "Trip members can read contributions" on public.contributions for select using (public.is_trip_member(trip_id));

-- ── payouts ───────────────────────────────────────────────────────────────────
alter table public.payouts enable row level security;
create policy "Trip members can read payouts" on public.payouts for select using (public.is_trip_member(trip_id));

-- ── audit_logs ────────────────────────────────────────────────────────────────
alter table public.audit_logs enable row level security;
create policy "Trip members can read audit logs" on public.audit_logs for select using (public.is_trip_member(trip_id));

-- ── invites ───────────────────────────────────────────────────────────────────
alter table public.invites enable row level security;
create policy "Trip organizers can read invites" on public.invites for select using (public.is_trip_organizer(trip_id));

-- ── client_ops ────────────────────────────────────────────────────────────────
alter table public.client_ops enable row level security;
-- no direct access; only used inside security-definer RPCs
