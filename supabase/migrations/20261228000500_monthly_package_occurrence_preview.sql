begin;

create function public.preview_monthly_package_occurrences(
  p_start_date date,
  p_frequency text,
  p_weekly_off smallint,
  p_start_times time[],
  p_durations smallint[]
)
returns table (
  service_date date,
  visit_slot integer,
  start_time time,
  end_time time,
  duration_minutes integer,
  pricing_version integer
)
language plpgsql stable security definer set search_path = ''
as $$
declare
  preview record;
  slots integer;
  slot integer;
  seconds_from_midnight numeric;
begin
  select * into strict preview from public.preview_monthly_package(
    p_start_date, p_frequency, p_weekly_off
  );
  if not preview.schedule_supported then
    raise exception 'Monthly package scheduling is not configured';
  end if;
  slots := case when p_frequency = 'monthly_once' then 1 else 2 end;
  if p_start_times is null or p_durations is null
    or array_ndims(p_start_times) <> 1 or array_ndims(p_durations) <> 1
    or array_lower(p_start_times, 1) <> 1 or array_lower(p_durations, 1) <> 1
    or cardinality(p_start_times) <> slots or cardinality(p_durations) <> slots
    or array_position(p_start_times, null) is not null
    or array_position(p_durations, null) is not null
  then
    raise exception 'Choose a start time and duration for each visit';
  end if;
  for slot in 1..slots loop
    if p_durations[slot] not in (60, 90, 120, 150)
      and not exists (
        select 1 from public.service_duration_options
        where minutes = p_durations[slot] and enabled
      )
    then
      raise exception 'Selected service duration is not available';
    end if;
    seconds_from_midnight := extract(epoch from p_start_times[slot]);
    if seconds_from_midnight + p_durations[slot] * 60 >= 86400 then
      raise exception 'A visit cannot end at or after midnight';
    end if;
  end loop;

  return query
  select p_start_date + day_offset, slot_number,
    p_start_times[slot_number],
    (p_start_times[slot_number] + make_interval(mins => p_durations[slot_number]))::time,
    p_durations[slot_number]::integer, preview.pricing_version
  from generate_series(0, preview.duration_days - 1) as days(day_offset)
  cross join generate_series(1, slots) as visits(slot_number)
  where not (p_start_date + day_offset = any(preview.weekly_off_dates))
  order by day_offset, slot_number;
end;
$$;
revoke all on function public.preview_monthly_package_occurrences(date, text, smallint, time[], smallint[])
  from public, anon;
grant execute on function public.preview_monthly_package_occurrences(date, text, smallint, time[], smallint[])
  to authenticated;

commit;
