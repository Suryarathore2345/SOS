-- Auto-link: when a user signs up or signs in, claim any trip_members rows
-- whose email matches and whose user_id is still NULL.

-- 1. Replace handle_new_user to also auto-link on signup
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    coalesce(new.raw_user_meta_data->>'avatar_url', new.raw_user_meta_data->>'picture', '')
  );

  -- auto-link any trip_members rows with matching email
  if new.email is not null then
    update public.trip_members
    set user_id = new.id
    where lower(email) = lower(new.email)
      and user_id is null;
  end if;

  return new;
end;
$$;

-- 2. RPC to call on every login (catches members added after the user signed up)
create or replace function public.claim_trip_memberships()
returns int language plpgsql security definer set search_path = '' as $$
declare
  v_email text;
  v_count int;
begin
  select email into v_email from auth.users where id = auth.uid();
  if v_email is null then return 0; end if;

  update public.trip_members
  set user_id = auth.uid()
  where lower(email) = lower(v_email)
    and user_id is null;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
