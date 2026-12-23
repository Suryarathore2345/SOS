-- Update claim_trip_memberships to also set profile name from the
-- first linked trip_members row (the name the organizer added).
-- Only updates if the profile name looks like an email prefix
-- (i.e. the user hasn't set a real name via Google or manually).

create or replace function public.claim_trip_memberships()
returns int language plpgsql security definer set search_path = '' as $$
declare
  v_email text;
  v_count int;
  v_member_name text;
  v_current_name text;
begin
  select email into v_email from auth.users where id = auth.uid();
  if v_email is null then return 0; end if;

  update public.trip_members
  set user_id = auth.uid()
  where lower(email) = lower(v_email)
    and user_id is null;

  get diagnostics v_count = row_count;

  -- If we linked any rows, update profile name from the first match
  -- but only if the current profile name looks auto-generated (email prefix)
  if v_count > 0 then
    select full_name into v_current_name from public.profiles where id = auth.uid();
    if v_current_name is null or v_current_name = '' or v_current_name = split_part(v_email, '@', 1) then
      select tm.full_name into v_member_name
      from public.trip_members tm
      where tm.user_id = auth.uid() and tm.full_name is not null and tm.full_name <> ''
      order by tm.created_at asc
      limit 1;
      if v_member_name is not null then
        update public.profiles set full_name = v_member_name where id = auth.uid();
      end if;
    end if;
  end if;

  return v_count;
end;
$$;

-- Also update handle_new_user to pick up member name on first signup
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_member_name text;
begin
  -- Auto-link any trip_members rows with matching email
  if new.email is not null then
    update public.trip_members
    set user_id = new.id
    where lower(email) = lower(new.email)
      and user_id is null;

    -- Get name from the first linked member row
    select tm.full_name into v_member_name
    from public.trip_members tm
    where tm.user_id = new.id and tm.full_name is not null and tm.full_name <> ''
    order by tm.created_at asc
    limit 1;
  end if;

  insert into public.profiles (id, full_name, avatar_url)
  values (
    new.id,
    coalesce(
      v_member_name,
      new.raw_user_meta_data->>'full_name',
      new.raw_user_meta_data->>'name',
      split_part(new.email, '@', 1)
    ),
    coalesce(new.raw_user_meta_data->>'avatar_url', new.raw_user_meta_data->>'picture', '')
  );

  return new;
end;
$$;
