-- Fix: allow clearing budget by passing -1 as sentinel for NULL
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
    budget_paise = case
      when p_budget_paise = -1 then null
      when p_budget_paise is not null then p_budget_paise
      else budget_paise
    end,
    description = coalesce(p_description, description)
  where id = p_trip_id;

  v_prev := jsonb_build_object('trip_id', p_trip_id);
  perform public.save_op(p_client_op_id, v_prev);
  return v_prev;
end;
$$;
