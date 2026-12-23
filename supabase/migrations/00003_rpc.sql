-- Phase 6: RPC functions (security definer, set search_path = '')
-- Every write takes p_client_op_id for idempotency.

-- ── helper: check idempotency ─────────────────────────────────────────────────
create or replace function public.check_idempotent(p_client_op_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_result jsonb;
begin
  select result into v_result from public.client_ops where client_op_id = p_client_op_id;
  return v_result; -- null if not found
end;
$$;

create or replace function public.save_op(p_client_op_id uuid, p_result jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.client_ops (client_op_id, result) values (p_client_op_id, p_result)
  on conflict (client_op_id) do nothing;
end;
$$;

-- ── default categories constant ───────────────────────────────────────────────
-- Matches src/lib/db.ts DEFAULT_CATEGORIES
create or replace function public.default_categories()
returns jsonb language sql immutable as $$
  select '[
    {"name":"Food","icon":"utensils","color":"#C0763A"},
    {"name":"Beverages","icon":"coffee","color":"#8A5A44"},
    {"name":"Hotel / Stay","icon":"bed","color":"#4B8F91"},
    {"name":"Travel","icon":"bus","color":"#30475E"},
    {"name":"Activities","icon":"ticket","color":"#47745E"},
    {"name":"Shopping","icon":"bag","color":"#7B6BA8"},
    {"name":"Other","icon":"tag","color":"#6B7C8C"}
  ]'::jsonb;
$$;

-- ══════════════════════════════════════════════════════════════════════════════
-- create_trip
-- ══════════════════════════════════════════════════════════════════════════════
create or replace function public.create_trip(
  p_client_op_id uuid,
  p_name text,
  p_destination text default '',
  p_start_date date default current_date,
  p_end_date date default current_date,
  p_currency text default 'INR',
  p_budget_paise bigint default null,
  p_description text default '',
  p_organizer_name text default ''
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_prev jsonb; v_trip_id uuid; v_member_id uuid; v_cats jsonb; v_cat jsonb;
begin
  v_prev := public.check_idempotent(p_client_op_id);
  if v_prev is not null then return v_prev; end if;

  v_trip_id := gen_random_uuid();
  v_member_id := gen_random_uuid();

  insert into public.trips (id, name, destination, start_date, end_date, currency, budget_paise, description)
  values (v_trip_id, p_name, p_destination, p_start_date, p_end_date, p_currency, p_budget_paise, p_description);

  insert into public.trip_members (id, trip_id, user_id, full_name, role)
  values (v_member_id, v_trip_id, auth.uid(),
    coalesce(nullif(p_organizer_name, ''), (select full_name from public.profiles where id = auth.uid())),
    'organizer');

  v_cats := public.default_categories();
  for v_cat in select * from jsonb_array_elements(v_cats)
  loop
    insert into public.categories (trip_id, name, icon, color)
    values (v_trip_id, v_cat->>'name', v_cat->>'icon', v_cat->>'color');
  end loop;

  v_prev := jsonb_build_object('trip_id', v_trip_id, 'member_id', v_member_id);
  perform public.save_op(p_client_op_id, v_prev);
  return v_prev;
end;
$$;

-- ══════════════════════════════════════════════════════════════════════════════
-- add_member (organizer only)
-- ══════════════════════════════════════════════════════════════════════════════
create or replace function public.add_member(
  p_client_op_id uuid,
  p_trip_id uuid,
  p_full_name text,
  p_email text default '',
  p_phone text default '',
  p_role text default 'member'
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_prev jsonb; v_id uuid;
begin
  v_prev := public.check_idempotent(p_client_op_id);
  if v_prev is not null then return v_prev; end if;

  if not public.is_trip_organizer(p_trip_id) then
    raise exception 'Only an organizer can add members';
  end if;

  v_id := gen_random_uuid();
  insert into public.trip_members (id, trip_id, full_name, email, phone, role)
  values (v_id, p_trip_id, p_full_name, p_email, p_phone, p_role);

  v_prev := jsonb_build_object('member_id', v_id);
  perform public.save_op(p_client_op_id, v_prev);
  return v_prev;
end;
$$;

-- ══════════════════════════════════════════════════════════════════════════════
-- revoke_member (organizer only, archives the member)
-- ══════════════════════════════════════════════════════════════════════════════
create or replace function public.revoke_member(
  p_client_op_id uuid,
  p_trip_id uuid,
  p_member_id uuid
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_prev jsonb; v_role text; v_org_count int;
begin
  v_prev := public.check_idempotent(p_client_op_id);
  if v_prev is not null then return v_prev; end if;

  if not public.is_trip_organizer(p_trip_id) then
    raise exception 'Only an organizer can revoke members';
  end if;

  select role into v_role from public.trip_members where id = p_member_id and trip_id = p_trip_id and status = 'active';
  if v_role is null then raise exception 'Member not found or already archived'; end if;

  if v_role = 'organizer' then
    select count(*) into v_org_count from public.trip_members
    where trip_id = p_trip_id and role = 'organizer' and status = 'active' and id <> p_member_id;
    if v_org_count = 0 then raise exception 'A trip needs at least one active organizer'; end if;
  end if;

  update public.trip_members set status = 'archived' where id = p_member_id;

  v_prev := jsonb_build_object('member_id', p_member_id, 'status', 'archived');
  perform public.save_op(p_client_op_id, v_prev);
  return v_prev;
end;
$$;

-- ══════════════════════════════════════════════════════════════════════════════
-- update_member (organizer only — update name, email, phone, role, status)
-- ══════════════════════════════════════════════════════════════════════════════
create or replace function public.update_member(
  p_client_op_id uuid,
  p_member_id uuid,
  p_full_name text default null,
  p_email text default null,
  p_phone text default null,
  p_role text default null,
  p_status text default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_prev jsonb; v_trip uuid; v_org_count int;
begin
  v_prev := public.check_idempotent(p_client_op_id);
  if v_prev is not null then return v_prev; end if;

  select trip_id into v_trip from public.trip_members where id = p_member_id;
  if v_trip is null then raise exception 'Member not found'; end if;

  if not public.is_trip_organizer(v_trip) then
    raise exception 'Only an organizer can update members';
  end if;

  if p_full_name is not null then update public.trip_members set full_name = p_full_name where id = p_member_id; end if;
  if p_email is not null then update public.trip_members set email = p_email where id = p_member_id; end if;
  if p_phone is not null then update public.trip_members set phone = p_phone where id = p_member_id; end if;
  if p_role is not null then
    if p_role not in ('organizer','member','read_only') then raise exception 'Invalid role'; end if;
    update public.trip_members set role = p_role::public.member_role where id = p_member_id;
  end if;
  if p_status is not null then
    if p_status not in ('active','archived') then raise exception 'Invalid status'; end if;
    if p_status = 'archived' then
      select count(*) into v_org_count from public.trip_members
      where trip_id = v_trip and role = 'organizer' and status = 'active' and id <> p_member_id;
      if v_org_count = 0 then raise exception 'A trip needs at least one active organizer'; end if;
    end if;
    update public.trip_members set status = p_status::public.member_status where id = p_member_id;
  end if;

  v_prev := jsonb_build_object('member_id', p_member_id);
  perform public.save_op(p_client_op_id, v_prev);
  return v_prev;
end;
$$;

-- ══════════════════════════════════════════════════════════════════════════════
-- create_invite (organizer only)
-- ══════════════════════════════════════════════════════════════════════════════
create or replace function public.create_invite(
  p_client_op_id uuid,
  p_trip_id uuid,
  p_token_hash text,
  p_role text default 'member',
  p_max_uses integer default 10,
  p_expires_at timestamptz default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_prev jsonb; v_id uuid;
begin
  v_prev := public.check_idempotent(p_client_op_id);
  if v_prev is not null then return v_prev; end if;

  if not public.is_trip_organizer(p_trip_id) then
    raise exception 'Only an organizer can create invites';
  end if;

  v_id := gen_random_uuid();
  insert into public.invites (id, trip_id, token_hash, role, max_uses, expires_at, created_by)
  values (v_id, p_trip_id, p_token_hash, p_role, p_max_uses, p_expires_at, auth.uid());

  v_prev := jsonb_build_object('invite_id', v_id);
  perform public.save_op(p_client_op_id, v_prev);
  return v_prev;
end;
$$;

-- ══════════════════════════════════════════════════════════════════════════════
-- redeem_invite
-- ══════════════════════════════════════════════════════════════════════════════
create or replace function public.redeem_invite(
  p_client_op_id uuid,
  p_token_hash text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_prev jsonb; v_invite record; v_existing uuid; v_member_id uuid;
begin
  v_prev := public.check_idempotent(p_client_op_id);
  if v_prev is not null then return v_prev; end if;

  select * into v_invite from public.invites
  where token_hash = p_token_hash and not is_revoked
  for update;

  if v_invite is null then raise exception 'Invite not found or revoked'; end if;
  if v_invite.expires_at is not null and v_invite.expires_at < now() then raise exception 'Invite has expired'; end if;
  if v_invite.used_count >= v_invite.max_uses then raise exception 'Invite has reached max uses'; end if;

  -- check if user is already a member
  select id into v_existing from public.trip_members
  where trip_id = v_invite.trip_id and user_id = auth.uid() and status = 'active';

  if v_existing is not null then
    v_prev := jsonb_build_object('member_id', v_existing, 'already_member', true);
    perform public.save_op(p_client_op_id, v_prev);
    return v_prev;
  end if;

  v_member_id := gen_random_uuid();
  insert into public.trip_members (id, trip_id, user_id, full_name, role)
  values (v_member_id, v_invite.trip_id, auth.uid(),
    (select full_name from public.profiles where id = auth.uid()),
    v_invite.role);

  update public.invites set used_count = used_count + 1 where id = v_invite.id;

  v_prev := jsonb_build_object('member_id', v_member_id, 'trip_id', v_invite.trip_id);
  perform public.save_op(p_client_op_id, v_prev);
  return v_prev;
end;
$$;

-- ══════════════════════════════════════════════════════════════════════════════
-- Largest-remainder allocation in SQL (mirrors src/lib/splits.ts quota())
-- ══════════════════════════════════════════════════════════════════════════════
create or replace function public.compute_splits(
  p_total bigint,
  p_method text,
  p_participant_ids uuid[],
  p_split_inputs jsonb
) returns jsonb language plpgsql immutable as $$
declare
  v_n int; v_ids uuid[]; v_weights bigint[]; v_sum bigint; v_shares bigint[];
  v_remainders bigint[]; v_left bigint; v_result jsonb; i int;
  v_order int[]; v_temp_order int[];
begin
  -- deduplicate and sort participant_ids for deterministic output
  select array_agg(distinct u order by u) into v_ids from unnest(p_participant_ids) u;
  v_n := array_length(v_ids, 1);
  if v_n is null or v_n = 0 then raise exception 'Choose at least one person'; end if;

  if p_method = 'equal' then
    v_weights := array_fill(1::bigint, array[v_n]);
  elsif p_method = 'exact' then
    -- exact: values are paise, must add up to total
    v_result := '[]'::jsonb;
    v_sum := 0;
    for i in 1..v_n loop
      v_weights := v_weights || (p_split_inputs->>v_ids[i]::text)::bigint;
      v_sum := v_sum + v_weights[i];
    end loop;
    if v_sum <> p_total then raise exception 'Amounts must add up to the full amount'; end if;
    v_result := '[]'::jsonb;
    for i in 1..v_n loop
      v_result := v_result || jsonb_build_object('member_id', v_ids[i], 'amount_paise', v_weights[i]);
    end loop;
    return v_result;
  else
    -- percentage or weighted
    for i in 1..v_n loop
      v_weights := v_weights || (p_split_inputs->>v_ids[i]::text)::bigint;
    end loop;
    if p_method = 'percentage' then
      v_sum := 0;
      for i in 1..v_n loop v_sum := v_sum + v_weights[i]; end loop;
      if v_sum <> 10000 then raise exception 'Percentages must add up to 100'; end if;
    end if;
  end if;

  -- largest-remainder allocation
  v_sum := 0;
  for i in 1..v_n loop v_sum := v_sum + v_weights[i]; end loop;

  v_shares := array_fill(0::bigint, array[v_n]);
  v_remainders := array_fill(0::bigint, array[v_n]);

  for i in 1..v_n loop
    v_shares[i] := (p_total * v_weights[i]) / v_sum;
    v_remainders[i] := (p_total * v_weights[i]) % v_sum;
  end loop;

  v_left := p_total;
  for i in 1..v_n loop v_left := v_left - v_shares[i]; end loop;

  -- sort indices by remainder desc, then by member id asc for ties
  v_order := array_fill(0, array[v_n]);
  for i in 1..v_n loop v_order[i] := i; end loop;

  -- simple bubble sort (n is small, typically <20)
  for i in 1..v_n loop
    for v_temp_order in (i+1)..v_n loop -- using v_temp_order as j
      if v_remainders[v_order[v_temp_order]] > v_remainders[v_order[i]]
         or (v_remainders[v_order[v_temp_order]] = v_remainders[v_order[i]]
             and v_ids[v_order[v_temp_order]] < v_ids[v_order[i]]) then
        declare tmp int;
        begin
          tmp := v_order[i];
          v_order[i] := v_order[v_temp_order];
          v_order[v_temp_order] := tmp;
        end;
      end if;
    end loop;
  end loop;

  for i in 1..v_n loop
    exit when v_left <= 0;
    v_shares[v_order[i]] := v_shares[v_order[i]] + 1;
    v_left := v_left - 1;
  end loop;

  v_result := '[]'::jsonb;
  for i in 1..v_n loop
    v_result := v_result || jsonb_build_object('member_id', v_ids[i], 'amount_paise', v_shares[i]);
  end loop;
  return v_result;
end;
$$;

-- ══════════════════════════════════════════════════════════════════════════════
-- add_expense
-- ══════════════════════════════════════════════════════════════════════════════
create or replace function public.add_expense(
  p_client_op_id uuid,
  p_trip_id uuid,
  p_title text,
  p_amount_paise bigint,
  p_paid_by uuid,
  p_payment_mode text default 'upi',
  p_category_id uuid default null,
  p_expense_date date default current_date,
  p_notes text default '',
  p_split_method text default 'equal',
  p_participant_ids uuid[] default '{}',
  p_split_inputs jsonb default '{}'
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_prev jsonb; v_id uuid; v_splits jsonb; v_split jsonb;
  v_cat_name text; v_caller_role text;
begin
  v_prev := public.check_idempotent(p_client_op_id);
  if v_prev is not null then return v_prev; end if;

  -- check caller is at least a member
  select role into v_caller_role from public.trip_members
  where trip_id = p_trip_id and user_id = auth.uid() and status = 'active';
  if v_caller_role is null or v_caller_role = 'read_only' then
    raise exception 'You do not have permission to add expenses';
  end if;

  -- validate payer is a trip member
  if not exists (select 1 from public.trip_members where id = p_paid_by and trip_id = p_trip_id) then
    raise exception 'The payer is not a member of this trip';
  end if;

  -- validate category
  select name into v_cat_name from public.categories where id = p_category_id and trip_id = p_trip_id;
  if v_cat_name is null then raise exception 'Pick a category from this trip'; end if;

  -- compute splits server-side
  v_splits := public.compute_splits(p_amount_paise, p_split_method, p_participant_ids, p_split_inputs);

  v_id := gen_random_uuid();
  insert into public.expenses (id, trip_id, title, amount_paise, payment_mode, category_id, category_name, expense_date, notes, split_method, split_inputs)
  values (v_id, p_trip_id, coalesce(nullif(trim(p_title), ''), v_cat_name), p_amount_paise, p_payment_mode, p_category_id, v_cat_name, p_expense_date, trim(p_notes), p_split_method, p_split_inputs);

  insert into public.expense_payers (expense_id, member_id, amount_paise)
  values (v_id, p_paid_by, p_amount_paise);

  for v_split in select * from jsonb_array_elements(v_splits)
  loop
    insert into public.expense_splits (expense_id, member_id, amount_paise)
    values (v_id, (v_split->>'member_id')::uuid, (v_split->>'amount_paise')::bigint);
  end loop;

  -- audit
  insert into public.audit_logs (trip_id, entity_type, entity_id, action, after_data, performed_by)
  values (p_trip_id, 'expense', v_id, 'create',
    jsonb_build_object('title', p_title, 'amount_paise', p_amount_paise, 'paid_by', p_paid_by, 'split_method', p_split_method),
    auth.uid());

  v_prev := jsonb_build_object('expense_id', v_id);
  perform public.save_op(p_client_op_id, v_prev);
  return v_prev;
end;
$$;

-- ══════════════════════════════════════════════════════════════════════════════
-- update_expense (optimistic concurrency via expected_version)
-- ══════════════════════════════════════════════════════════════════════════════
create or replace function public.update_expense(
  p_client_op_id uuid,
  p_expense_id uuid,
  p_expected_version integer,
  p_title text,
  p_amount_paise bigint,
  p_paid_by uuid,
  p_payment_mode text default 'upi',
  p_category_id uuid default null,
  p_expense_date date default current_date,
  p_notes text default '',
  p_split_method text default 'equal',
  p_participant_ids uuid[] default '{}',
  p_split_inputs jsonb default '{}'
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_prev jsonb; v_exp record; v_splits jsonb; v_split jsonb;
  v_cat_name text; v_caller_role text; v_caller_member_id uuid;
begin
  v_prev := public.check_idempotent(p_client_op_id);
  if v_prev is not null then return v_prev; end if;

  select * into v_exp from public.expenses where id = p_expense_id for update;
  if v_exp is null or v_exp.is_deleted then raise exception 'This expense no longer exists'; end if;
  if v_exp.version <> p_expected_version then raise exception 'Version conflict: expected %, got %', p_expected_version, v_exp.version; end if;

  -- check caller permissions: organizer can edit any, member can edit own
  select tm.role, tm.id into v_caller_role, v_caller_member_id from public.trip_members tm
  where tm.trip_id = v_exp.trip_id and tm.user_id = auth.uid() and tm.status = 'active';
  if v_caller_role is null or v_caller_role = 'read_only' then
    raise exception 'You do not have permission to edit expenses';
  end if;
  if v_caller_role = 'member' then
    if not exists (select 1 from public.expense_payers where expense_id = p_expense_id and member_id = v_caller_member_id) then
      raise exception 'Members can only edit their own expenses';
    end if;
  end if;

  select name into v_cat_name from public.categories where id = p_category_id and trip_id = v_exp.trip_id;
  if v_cat_name is null then raise exception 'Pick a category from this trip'; end if;

  v_splits := public.compute_splits(p_amount_paise, p_split_method, p_participant_ids, p_split_inputs);

  -- audit before
  insert into public.audit_logs (trip_id, entity_type, entity_id, action, before_data, after_data, performed_by)
  values (v_exp.trip_id, 'expense', p_expense_id, 'update',
    row_to_json(v_exp)::jsonb,
    jsonb_build_object('title', p_title, 'amount_paise', p_amount_paise, 'paid_by', p_paid_by, 'split_method', p_split_method),
    auth.uid());

  update public.expenses set
    title = coalesce(nullif(trim(p_title), ''), v_cat_name),
    amount_paise = p_amount_paise, payment_mode = p_payment_mode,
    category_id = p_category_id, category_name = v_cat_name,
    expense_date = p_expense_date, notes = trim(p_notes),
    split_method = p_split_method, split_inputs = p_split_inputs,
    version = v_exp.version + 1
  where id = p_expense_id;

  delete from public.expense_payers where expense_id = p_expense_id;
  insert into public.expense_payers (expense_id, member_id, amount_paise) values (p_expense_id, p_paid_by, p_amount_paise);

  delete from public.expense_splits where expense_id = p_expense_id;
  for v_split in select * from jsonb_array_elements(v_splits)
  loop
    insert into public.expense_splits (expense_id, member_id, amount_paise)
    values (p_expense_id, (v_split->>'member_id')::uuid, (v_split->>'amount_paise')::bigint);
  end loop;

  v_prev := jsonb_build_object('expense_id', p_expense_id, 'version', v_exp.version + 1);
  perform public.save_op(p_client_op_id, v_prev);
  return v_prev;
end;
$$;

-- ══════════════════════════════════════════════════════════════════════════════
-- delete_expense (soft delete)
-- ══════════════════════════════════════════════════════════════════════════════
create or replace function public.delete_expense(
  p_client_op_id uuid,
  p_expense_id uuid
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_prev jsonb; v_exp record; v_caller_role text; v_caller_member_id uuid;
begin
  v_prev := public.check_idempotent(p_client_op_id);
  if v_prev is not null then return v_prev; end if;

  select * into v_exp from public.expenses where id = p_expense_id for update;
  if v_exp is null or v_exp.is_deleted then
    v_prev := jsonb_build_object('expense_id', p_expense_id, 'already_deleted', true);
    perform public.save_op(p_client_op_id, v_prev);
    return v_prev;
  end if;

  select tm.role, tm.id into v_caller_role, v_caller_member_id from public.trip_members tm
  where tm.trip_id = v_exp.trip_id and tm.user_id = auth.uid() and tm.status = 'active';
  if v_caller_role is null or v_caller_role = 'read_only' then
    raise exception 'You do not have permission to delete expenses';
  end if;
  if v_caller_role = 'member' then
    if not exists (select 1 from public.expense_payers where expense_id = p_expense_id and member_id = v_caller_member_id) then
      raise exception 'Members can only delete their own expenses';
    end if;
  end if;

  update public.expenses set is_deleted = true, version = v_exp.version + 1 where id = p_expense_id;

  insert into public.audit_logs (trip_id, entity_type, entity_id, action, before_data, performed_by)
  values (v_exp.trip_id, 'expense', p_expense_id, 'delete', row_to_json(v_exp)::jsonb, auth.uid());

  v_prev := jsonb_build_object('expense_id', p_expense_id);
  perform public.save_op(p_client_op_id, v_prev);
  return v_prev;
end;
$$;

-- ══════════════════════════════════════════════════════════════════════════════
-- add_contribution (organizer only)
-- ══════════════════════════════════════════════════════════════════════════════
create or replace function public.add_contribution(
  p_client_op_id uuid,
  p_trip_id uuid,
  p_member_id uuid,
  p_amount_paise bigint,
  p_payment_mode text default 'upi',
  p_contribution_date date default current_date
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_prev jsonb; v_id uuid;
begin
  v_prev := public.check_idempotent(p_client_op_id);
  if v_prev is not null then return v_prev; end if;

  if not public.is_trip_organizer(p_trip_id) then raise exception 'Only an organizer can record contributions'; end if;
  if not exists (select 1 from public.trip_members where id = p_member_id and trip_id = p_trip_id) then
    raise exception 'That person is not a member of this trip';
  end if;

  v_id := gen_random_uuid();
  insert into public.contributions (id, trip_id, member_id, amount_paise, payment_mode, contribution_date)
  values (v_id, p_trip_id, p_member_id, p_amount_paise, p_payment_mode, p_contribution_date);

  insert into public.audit_logs (trip_id, entity_type, entity_id, action, after_data, performed_by)
  values (p_trip_id, 'contribution', v_id, 'create',
    jsonb_build_object('member_id', p_member_id, 'amount_paise', p_amount_paise), auth.uid());

  v_prev := jsonb_build_object('contribution_id', v_id);
  perform public.save_op(p_client_op_id, v_prev);
  return v_prev;
end;
$$;

-- ══════════════════════════════════════════════════════════════════════════════
-- update_contribution (organizer only)
-- ══════════════════════════════════════════════════════════════════════════════
create or replace function public.update_contribution(
  p_client_op_id uuid,
  p_contribution_id uuid,
  p_member_id uuid,
  p_amount_paise bigint,
  p_payment_mode text default 'upi',
  p_contribution_date date default current_date
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_prev jsonb; v_old record;
begin
  v_prev := public.check_idempotent(p_client_op_id);
  if v_prev is not null then return v_prev; end if;

  select * into v_old from public.contributions where id = p_contribution_id for update;
  if v_old is null or v_old.is_deleted then raise exception 'This payment no longer exists'; end if;

  if not public.is_trip_organizer(v_old.trip_id) then raise exception 'Only an organizer can edit contributions'; end if;

  insert into public.audit_logs (trip_id, entity_type, entity_id, action, before_data, after_data, performed_by)
  values (v_old.trip_id, 'contribution', p_contribution_id, 'update', row_to_json(v_old)::jsonb,
    jsonb_build_object('member_id', p_member_id, 'amount_paise', p_amount_paise), auth.uid());

  update public.contributions set
    member_id = p_member_id, amount_paise = p_amount_paise,
    payment_mode = p_payment_mode, contribution_date = p_contribution_date,
    version = v_old.version + 1
  where id = p_contribution_id;

  v_prev := jsonb_build_object('contribution_id', p_contribution_id, 'version', v_old.version + 1);
  perform public.save_op(p_client_op_id, v_prev);
  return v_prev;
end;
$$;

-- ══════════════════════════════════════════════════════════════════════════════
-- delete_contribution (organizer only, soft delete)
-- ══════════════════════════════════════════════════════════════════════════════
create or replace function public.delete_contribution(
  p_client_op_id uuid,
  p_contribution_id uuid
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_prev jsonb; v_old record;
begin
  v_prev := public.check_idempotent(p_client_op_id);
  if v_prev is not null then return v_prev; end if;

  select * into v_old from public.contributions where id = p_contribution_id for update;
  if v_old is null or v_old.is_deleted then
    v_prev := jsonb_build_object('contribution_id', p_contribution_id, 'already_deleted', true);
    perform public.save_op(p_client_op_id, v_prev);
    return v_prev;
  end if;

  if not public.is_trip_organizer(v_old.trip_id) then raise exception 'Only an organizer can delete contributions'; end if;

  update public.contributions set is_deleted = true, version = v_old.version + 1 where id = p_contribution_id;

  insert into public.audit_logs (trip_id, entity_type, entity_id, action, before_data, performed_by)
  values (v_old.trip_id, 'contribution', p_contribution_id, 'delete', row_to_json(v_old)::jsonb, auth.uid());

  v_prev := jsonb_build_object('contribution_id', p_contribution_id);
  perform public.save_op(p_client_op_id, v_prev);
  return v_prev;
end;
$$;

-- ══════════════════════════════════════════════════════════════════════════════
-- add_payout (organizer only)
-- ══════════════════════════════════════════════════════════════════════════════
create or replace function public.add_payout(
  p_client_op_id uuid,
  p_trip_id uuid,
  p_member_id uuid,
  p_amount_paise bigint,
  p_payment_mode text default 'upi',
  p_payout_date date default current_date
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_prev jsonb; v_id uuid;
begin
  v_prev := public.check_idempotent(p_client_op_id);
  if v_prev is not null then return v_prev; end if;

  if not public.is_trip_organizer(p_trip_id) then raise exception 'Only an organizer can record payouts'; end if;
  if not exists (select 1 from public.trip_members where id = p_member_id and trip_id = p_trip_id) then
    raise exception 'That person is not a member of this trip';
  end if;

  v_id := gen_random_uuid();
  insert into public.payouts (id, trip_id, member_id, amount_paise, payment_mode, payout_date)
  values (v_id, p_trip_id, p_member_id, p_amount_paise, p_payment_mode, p_payout_date);

  insert into public.audit_logs (trip_id, entity_type, entity_id, action, after_data, performed_by)
  values (p_trip_id, 'payout', v_id, 'create',
    jsonb_build_object('member_id', p_member_id, 'amount_paise', p_amount_paise), auth.uid());

  v_prev := jsonb_build_object('payout_id', v_id);
  perform public.save_op(p_client_op_id, v_prev);
  return v_prev;
end;
$$;

-- ══════════════════════════════════════════════════════════════════════════════
-- update_payout (organizer only)
-- ══════════════════════════════════════════════════════════════════════════════
create or replace function public.update_payout(
  p_client_op_id uuid,
  p_payout_id uuid,
  p_member_id uuid,
  p_amount_paise bigint,
  p_payment_mode text default 'upi',
  p_payout_date date default current_date
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_prev jsonb; v_old record;
begin
  v_prev := public.check_idempotent(p_client_op_id);
  if v_prev is not null then return v_prev; end if;

  select * into v_old from public.payouts where id = p_payout_id for update;
  if v_old is null or v_old.is_deleted then raise exception 'This payout no longer exists'; end if;

  if not public.is_trip_organizer(v_old.trip_id) then raise exception 'Only an organizer can edit payouts'; end if;

  insert into public.audit_logs (trip_id, entity_type, entity_id, action, before_data, after_data, performed_by)
  values (v_old.trip_id, 'payout', p_payout_id, 'update', row_to_json(v_old)::jsonb,
    jsonb_build_object('member_id', p_member_id, 'amount_paise', p_amount_paise), auth.uid());

  update public.payouts set
    member_id = p_member_id, amount_paise = p_amount_paise,
    payment_mode = p_payment_mode, payout_date = p_payout_date,
    version = v_old.version + 1
  where id = p_payout_id;

  v_prev := jsonb_build_object('payout_id', p_payout_id, 'version', v_old.version + 1);
  perform public.save_op(p_client_op_id, v_prev);
  return v_prev;
end;
$$;

-- ══════════════════════════════════════════════════════════════════════════════
-- delete_payout (organizer only, soft delete)
-- ══════════════════════════════════════════════════════════════════════════════
create or replace function public.delete_payout(
  p_client_op_id uuid,
  p_payout_id uuid
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_prev jsonb; v_old record;
begin
  v_prev := public.check_idempotent(p_client_op_id);
  if v_prev is not null then return v_prev; end if;

  select * into v_old from public.payouts where id = p_payout_id for update;
  if v_old is null or v_old.is_deleted then
    v_prev := jsonb_build_object('payout_id', p_payout_id, 'already_deleted', true);
    perform public.save_op(p_client_op_id, v_prev);
    return v_prev;
  end if;

  if not public.is_trip_organizer(v_old.trip_id) then raise exception 'Only an organizer can delete payouts'; end if;

  update public.payouts set is_deleted = true, version = v_old.version + 1 where id = p_payout_id;

  insert into public.audit_logs (trip_id, entity_type, entity_id, action, before_data, performed_by)
  values (v_old.trip_id, 'payout', p_payout_id, 'delete', row_to_json(v_old)::jsonb, auth.uid());

  v_prev := jsonb_build_object('payout_id', p_payout_id);
  perform public.save_op(p_client_op_id, v_prev);
  return v_prev;
end;
$$;

-- ══════════════════════════════════════════════════════════════════════════════
-- close_trip / reopen_trip (organizer only)
-- ══════════════════════════════════════════════════════════════════════════════
create or replace function public.close_trip(p_client_op_id uuid, p_trip_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_prev jsonb;
begin
  v_prev := public.check_idempotent(p_client_op_id);
  if v_prev is not null then return v_prev; end if;
  if not public.is_trip_organizer(p_trip_id) then raise exception 'Only an organizer can close the trip'; end if;
  update public.trips set status = 'closed' where id = p_trip_id;
  v_prev := jsonb_build_object('trip_id', p_trip_id, 'status', 'closed');
  perform public.save_op(p_client_op_id, v_prev);
  return v_prev;
end;
$$;

create or replace function public.reopen_trip(p_client_op_id uuid, p_trip_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_prev jsonb;
begin
  v_prev := public.check_idempotent(p_client_op_id);
  if v_prev is not null then return v_prev; end if;
  if not public.is_trip_organizer(p_trip_id) then raise exception 'Only an organizer can reopen the trip'; end if;
  update public.trips set status = 'active' where id = p_trip_id;
  v_prev := jsonb_build_object('trip_id', p_trip_id, 'status', 'active');
  perform public.save_op(p_client_op_id, v_prev);
  return v_prev;
end;
$$;

-- ══════════════════════════════════════════════════════════════════════════════
-- update_trip (organizer only)
-- ══════════════════════════════════════════════════════════════════════════════
create or replace function public.update_trip(
  p_client_op_id uuid,
  p_trip_id uuid,
  p_name text default null,
  p_destination text default null,
  p_start_date date default null,
  p_end_date date default null,
  p_currency text default null,
  p_budget_paise bigint default null,
  p_description text default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_prev jsonb;
begin
  v_prev := public.check_idempotent(p_client_op_id);
  if v_prev is not null then return v_prev; end if;
  if not public.is_trip_organizer(p_trip_id) then raise exception 'Only an organizer can edit the trip'; end if;

  update public.trips set
    name = coalesce(p_name, name),
    destination = coalesce(p_destination, destination),
    start_date = coalesce(p_start_date, start_date),
    end_date = coalesce(p_end_date, end_date),
    currency = coalesce(p_currency, currency),
    budget_paise = case when p_budget_paise is not null then p_budget_paise else budget_paise end,
    description = coalesce(p_description, description)
  where id = p_trip_id;

  v_prev := jsonb_build_object('trip_id', p_trip_id);
  perform public.save_op(p_client_op_id, v_prev);
  return v_prev;
end;
$$;

-- ══════════════════════════════════════════════════════════════════════════════
-- add_category / update_category (organizer only)
-- ══════════════════════════════════════════════════════════════════════════════
create or replace function public.add_category(
  p_client_op_id uuid, p_trip_id uuid, p_name text, p_icon text default 'tag', p_color text default '#6B7C8C', p_description text default ''
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_prev jsonb; v_id uuid;
begin
  v_prev := public.check_idempotent(p_client_op_id);
  if v_prev is not null then return v_prev; end if;
  if not public.is_trip_organizer(p_trip_id) then raise exception 'Only an organizer can add categories'; end if;
  v_id := gen_random_uuid();
  insert into public.categories (id, trip_id, name, icon, color, description) values (v_id, p_trip_id, p_name, p_icon, p_color, p_description);
  v_prev := jsonb_build_object('category_id', v_id);
  perform public.save_op(p_client_op_id, v_prev);
  return v_prev;
end;
$$;

create or replace function public.update_category(
  p_client_op_id uuid, p_category_id uuid, p_name text default null, p_icon text default null, p_color text default null, p_description text default null, p_is_archived boolean default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_prev jsonb; v_trip_id uuid;
begin
  v_prev := public.check_idempotent(p_client_op_id);
  if v_prev is not null then return v_prev; end if;
  select trip_id into v_trip_id from public.categories where id = p_category_id;
  if v_trip_id is null then raise exception 'Category not found'; end if;
  if not public.is_trip_organizer(v_trip_id) then raise exception 'Only an organizer can edit categories'; end if;
  update public.categories set
    name = coalesce(p_name, name), icon = coalesce(p_icon, icon), color = coalesce(p_color, color),
    description = coalesce(p_description, description), is_archived = coalesce(p_is_archived, is_archived)
  where id = p_category_id;
  v_prev := jsonb_build_object('category_id', p_category_id);
  perform public.save_op(p_client_op_id, v_prev);
  return v_prev;
end;
$$;
