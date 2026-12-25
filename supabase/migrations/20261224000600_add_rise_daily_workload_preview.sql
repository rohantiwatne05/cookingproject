begin;

create function public.calculate_rise_daily_workload(
  p_cooking_minutes integer[],
  p_travel_minutes integer[],
  p_buffer_per_visit integer
)
returns table (
  visit_count integer,
  cooking_minutes bigint,
  travel_minutes bigint,
  buffer_minutes bigint,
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
  visits integer;
  cooking_total bigint;
  travel_total bigint;
  buffer_total bigint;
begin
  if p_cooking_minutes is null
    or (cardinality(p_cooking_minutes) > 0 and array_ndims(p_cooking_minutes) is distinct from 1)
    or exists (
      select 1 from unnest(p_cooking_minutes) as items(minutes)
      where items.minutes is null or items.minutes <= 0
    )
  then
    raise exception 'Provide a positive cooking duration for every visit';
  end if;

  if p_travel_minutes is null
    or (cardinality(p_travel_minutes) > 0 and array_ndims(p_travel_minutes) is distinct from 1)
    or exists (
      select 1 from unnest(p_travel_minutes) as items(minutes)
      where items.minutes is null or items.minutes < 0
    )
  then
    raise exception 'Provide a non-negative duration for every travel leg';
  end if;

  if p_buffer_per_visit is null or p_buffer_per_visit not between 0 and 480 then
    raise exception 'Provide a valid buffer duration per visit';
  end if;

  visits := cardinality(p_cooking_minutes);
  if cardinality(p_travel_minutes) <> greatest(visits - 1, 0) then
    raise exception 'Provide one travel duration between each pair of visits';
  end if;

  select coalesce(sum(items.minutes), 0) into cooking_total
  from unnest(p_cooking_minutes) as items(minutes);
  select coalesce(sum(items.minutes), 0) into travel_total
  from unnest(p_travel_minutes) as items(minutes);
  buffer_total := visits::bigint * p_buffer_per_visit;

  if cooking_total > 2147483647 or travel_total > 2147483647
    or buffer_total > 2147483647
  then
    raise exception 'Daily workload values are too large';
  end if;

  return query
  select visits, cooking_total, travel_total, buffer_total,
    workload.capacity_minutes, workload.total_workload_minutes,
    workload.remaining_minutes, workload.within_capacity
  from public.calculate_cook_daily_workload(
    cooking_total::integer, travel_total::integer, buffer_total::integer
  ) as workload;
end;
$$;

revoke all on function public.calculate_rise_daily_workload(integer[], integer[], integer)
  from public, anon, authenticated;
grant execute on function public.calculate_rise_daily_workload(integer[], integer[], integer)
  to authenticated, service_role;

commit;
