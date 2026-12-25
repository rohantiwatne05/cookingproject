begin;

create function public.preview_rise_daily_schedule(p_visits jsonb)
returns table (
  visit_count integer,
  cooking_minutes bigint,
  travel_minutes bigint,
  buffer_minutes bigint,
  capacity_minutes integer,
  total_workload_minutes bigint,
  remaining_minutes bigint,
  within_capacity boolean,
  has_overlap boolean,
  has_insufficient_gap boolean,
  exceeds_day boolean,
  fits_capacity_and_travel boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  configured_travel numeric;
  configured_buffer numeric;
  cooking_durations integer[];
  travel_durations integer[];
  overlap_found boolean;
  insufficient_gap_found boolean;
  exceeds_day_found boolean;
begin
  if jsonb_typeof(p_visits) is distinct from 'array' then
    raise exception 'Provide an array of visits for one day';
  end if;

  if jsonb_array_length(p_visits) > 1440 then
    raise exception 'Too many visits for one day';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_visits) as visits(item)
    where jsonb_typeof(visits.item) is distinct from 'object'
      or jsonb_typeof(visits.item -> 'start_time') is distinct from 'string'
      or coalesce(visits.item ->> 'start_time', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
      or jsonb_typeof(visits.item -> 'duration_minutes') is distinct from 'number'
      or coalesce(visits.item ->> 'duration_minutes', '') !~ '^[1-9][0-9]{0,3}$'
      or jsonb_typeof(visits.item -> 'address_id') is distinct from 'string'
      or coalesce(visits.item ->> 'address_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  ) then
    raise exception 'Each visit needs a valid start time, duration, and saved address ID';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_visits) as visits(item)
    where (visits.item ->> 'duration_minutes')::integer > 1440
  ) then
    raise exception 'A visit duration cannot exceed one day';
  end if;

  select
    max(numeric_value) filter (where key = 'rise_default_travel_minutes'),
    max(numeric_value) filter (where key = 'rise_visit_buffer_minutes')
  into configured_travel, configured_buffer
  from public.platform_settings
  where key in ('rise_default_travel_minutes', 'rise_visit_buffer_minutes');

  if configured_travel is null or configured_travel not between 1 and 480
    or configured_travel <> trunc(configured_travel)
    or configured_buffer is null or configured_buffer not between 0 and 480
    or configured_buffer <> trunc(configured_buffer)
  then
    raise exception 'RISE travel and buffer settings must be configured';
  end if;

  with visits as (
    select
      substring(item ->> 'start_time' from 1 for 2)::integer * 60
        + substring(item ->> 'start_time' from 4 for 2)::integer as start_minute,
      (item ->> 'duration_minutes')::integer as duration,
      (item ->> 'address_id')::uuid as address_id
    from jsonb_array_elements(p_visits) as entries(item)
  ), ordered as (
    select visits.*,
      lag(start_minute + duration) over visit_order as previous_end,
      lag(address_id) over visit_order as previous_address
    from visits
    window visit_order as (order by start_minute, duration, address_id)
  )
  select
    coalesce(array_agg(duration order by start_minute, duration, address_id), array[]::integer[]),
    coalesce(
      array_agg(
        case when address_id = previous_address then 0 else configured_travel::integer end
        order by start_minute, duration, address_id
      ) filter (where previous_end is not null),
      array[]::integer[]
    ),
    coalesce(bool_or(previous_end > start_minute), false),
    coalesce(bool_or(
      start_minute - previous_end < configured_buffer::integer
        + case when address_id = previous_address then 0 else configured_travel::integer end
    ), false),
    coalesce(bool_or(start_minute + duration + configured_buffer::integer > 1440), false)
  into cooking_durations, travel_durations, overlap_found,
    insufficient_gap_found, exceeds_day_found
  from ordered;

  return query
  select workload.visit_count, workload.cooking_minutes, workload.travel_minutes,
    workload.buffer_minutes, workload.capacity_minutes, workload.total_workload_minutes,
    workload.remaining_minutes, workload.within_capacity,
    overlap_found, insufficient_gap_found, exceeds_day_found,
    workload.within_capacity and not overlap_found
      and not insufficient_gap_found and not exceeds_day_found
  from public.calculate_rise_daily_workload(
    cooking_durations, travel_durations, configured_buffer::integer
  ) as workload;
end;
$$;

revoke all on function public.preview_rise_daily_schedule(jsonb)
  from public, anon, authenticated;
grant execute on function public.preview_rise_daily_schedule(jsonb)
  to authenticated, service_role;

commit;
