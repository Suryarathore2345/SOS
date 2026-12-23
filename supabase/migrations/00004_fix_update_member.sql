-- Fix: remove casts to nonexistent types in update_member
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
    update public.trip_members set role = p_role where id = p_member_id;
  end if;
  if p_status is not null then
    if p_status not in ('active','archived') then raise exception 'Invalid status'; end if;
    if p_status = 'archived' then
      select count(*) into v_org_count from public.trip_members
      where trip_id = v_trip and role = 'organizer' and status = 'active' and id <> p_member_id;
      if v_org_count = 0 then raise exception 'A trip needs at least one active organizer'; end if;
    end if;
    update public.trip_members set status = p_status where id = p_member_id;
  end if;

  v_prev := jsonb_build_object('member_id', p_member_id);
  perform public.save_op(p_client_op_id, v_prev);
  return v_prev;
end;
$$;
