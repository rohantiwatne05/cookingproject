begin;

create function public.calculate_cook_daily_workload(
  p_cooking_minutes integer,
  p_travel_minutes integer,
  p_buffer_minutes integer
)
returns table (
  capacity_minutes integer,
  total_workload_minutes bigint,
  remaining_minutes bigint,
  within_capacity boolean
)
language plpgsql
immutable
set search_path = ''
as $$
declare
  total_minutes bigint;
begin
  if p_cooking_minutes is null or p_cooking_minutes < 0
    or p_travel_minutes is null or p_travel_minutes < 0
    or p_buffer_minutes is null or p_buffer_minutes < 0
  then
    raise exception 'Workload minutes must be non-negative and specified';
  end if;

  total_minutes := p_cooking_minutes::bigint
    + p_travel_minutes::bigint
    + p_buffer_minutes::bigint;

  return query
  select 480, total_minutes, 480::bigint - total_minutes, total_minutes <= 480;
end;
$$;

revoke all on function public.calculate_cook_daily_workload(integer, integer, integer)
  from public, anon, authenticated;
grant execute on function public.calculate_cook_daily_workload(integer, integer, integer)
  to authenticated, service_role;

commit;
