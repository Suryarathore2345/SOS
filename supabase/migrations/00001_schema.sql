-- Phase 6: core schema
-- All money columns are bigint (paise). snake_case, is_ booleans.

-- ── profiles ──────────────────────────────────────────────────────────────────
create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text not null default '',
  avatar_url  text not null default '',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- auto-create profile on signup
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    coalesce(new.raw_user_meta_data->>'avatar_url', new.raw_user_meta_data->>'picture', '')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ── trips ─────────────────────────────────────────────────────────────────────
create table public.trips (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  destination  text not null default '',
  start_date   date not null,
  end_date     date not null,
  currency     text not null default 'INR',
  budget_paise bigint,
  description  text not null default '',
  status       text not null default 'active' check (status in ('active', 'closed')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- ── trip_members ──────────────────────────────────────────────────────────────
create table public.trip_members (
  id         uuid primary key default gen_random_uuid(),
  trip_id    uuid not null references public.trips(id) on delete cascade,
  user_id    uuid references auth.users(id) on delete set null,
  full_name  text not null,
  email      text not null default '',
  phone      text not null default '',
  role       text not null default 'member' check (role in ('organizer', 'member', 'read_only')),
  status     text not null default 'active' check (status in ('active', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_trip_members_trip on public.trip_members(trip_id);
create index idx_trip_members_user on public.trip_members(user_id) where user_id is not null;

-- ── categories ────────────────────────────────────────────────────────────────
create table public.categories (
  id          uuid primary key default gen_random_uuid(),
  trip_id     uuid not null references public.trips(id) on delete cascade,
  name        text not null,
  icon        text not null default 'tag',
  color       text not null default '#6B7C8C',
  description text not null default '',
  is_archived boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index idx_categories_trip on public.categories(trip_id);

-- ── expenses ──────────────────────────────────────────────────────────────────
create table public.expenses (
  id            uuid primary key default gen_random_uuid(),
  trip_id       uuid not null references public.trips(id) on delete cascade,
  title         text not null,
  amount_paise  bigint not null check (amount_paise > 0),
  payment_mode  text not null default 'upi' check (payment_mode in ('upi', 'cash')),
  category_id   uuid not null references public.categories(id),
  category_name text not null default '',
  expense_date  date not null,
  notes         text not null default '',
  split_method  text not null check (split_method in ('equal', 'exact', 'percentage', 'weighted')),
  split_inputs  jsonb not null default '{}',
  is_deleted    boolean not null default false,
  version       integer not null default 1,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index idx_expenses_trip on public.expenses(trip_id);

-- ── expense_payers ────────────────────────────────────────────────────────────
create table public.expense_payers (
  id           uuid primary key default gen_random_uuid(),
  expense_id   uuid not null references public.expenses(id) on delete cascade,
  member_id    uuid not null references public.trip_members(id),
  amount_paise bigint not null check (amount_paise > 0)
);

create index idx_expense_payers_expense on public.expense_payers(expense_id);

-- ── expense_splits ────────────────────────────────────────────────────────────
create table public.expense_splits (
  id           uuid primary key default gen_random_uuid(),
  expense_id   uuid not null references public.expenses(id) on delete cascade,
  member_id    uuid not null references public.trip_members(id),
  amount_paise bigint not null check (amount_paise >= 0)
);

create index idx_expense_splits_expense on public.expense_splits(expense_id);

-- ── contributions ─────────────────────────────────────────────────────────────
create table public.contributions (
  id                uuid primary key default gen_random_uuid(),
  trip_id           uuid not null references public.trips(id) on delete cascade,
  member_id         uuid not null references public.trip_members(id),
  amount_paise      bigint not null check (amount_paise > 0),
  payment_mode      text not null default 'upi' check (payment_mode in ('upi', 'cash')),
  contribution_date date not null,
  is_deleted        boolean not null default false,
  version           integer not null default 1,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index idx_contributions_trip on public.contributions(trip_id);

-- ── payouts ───────────────────────────────────────────────────────────────────
create table public.payouts (
  id           uuid primary key default gen_random_uuid(),
  trip_id      uuid not null references public.trips(id) on delete cascade,
  member_id    uuid not null references public.trip_members(id),
  amount_paise bigint not null check (amount_paise > 0),
  payment_mode text not null default 'upi' check (payment_mode in ('upi', 'cash')),
  payout_date  date not null,
  is_deleted   boolean not null default false,
  version      integer not null default 1,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index idx_payouts_trip on public.payouts(trip_id);

-- ── audit_logs ────────────────────────────────────────────────────────────────
create table public.audit_logs (
  id          uuid primary key default gen_random_uuid(),
  trip_id     uuid not null references public.trips(id) on delete cascade,
  entity_type text not null check (entity_type in ('expense', 'contribution', 'payout')),
  entity_id   uuid not null,
  action      text not null check (action in ('create', 'update', 'delete')),
  before_data jsonb,
  after_data  jsonb,
  performed_by uuid references auth.users(id),
  created_at  timestamptz not null default now()
);

create index idx_audit_logs_trip on public.audit_logs(trip_id);
create index idx_audit_logs_entity on public.audit_logs(entity_id);

-- ── invites ───────────────────────────────────────────────────────────────────
create table public.invites (
  id          uuid primary key default gen_random_uuid(),
  trip_id     uuid not null references public.trips(id) on delete cascade,
  token_hash  text not null unique,
  role        text not null default 'member' check (role in ('member', 'read_only')),
  max_uses    integer not null default 1,
  used_count  integer not null default 0,
  expires_at  timestamptz,
  is_revoked  boolean not null default false,
  created_by  uuid not null references auth.users(id),
  created_at  timestamptz not null default now()
);

create index idx_invites_trip on public.invites(trip_id);

-- ── client_ops (idempotency) ──────────────────────────────────────────────────
create table public.client_ops (
  client_op_id uuid primary key,
  result       jsonb not null default '{}',
  created_at   timestamptz not null default now()
);

-- ── updated_at trigger helper ─────────────────────────────────────────────────
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger trg_profiles_updated   before update on public.profiles      for each row execute function public.set_updated_at();
create trigger trg_trips_updated      before update on public.trips         for each row execute function public.set_updated_at();
create trigger trg_trip_members_updated before update on public.trip_members for each row execute function public.set_updated_at();
create trigger trg_categories_updated before update on public.categories    for each row execute function public.set_updated_at();
create trigger trg_expenses_updated   before update on public.expenses      for each row execute function public.set_updated_at();
create trigger trg_contributions_updated before update on public.contributions for each row execute function public.set_updated_at();
create trigger trg_payouts_updated    before update on public.payouts       for each row execute function public.set_updated_at();
