begin;

create or replace function public.admin_workforce_occurrences(p_date date)
returns table (
  id uuid, booking_id uuid, service_date date, start_time time, end_time time,
  status text, assigned_cook_id uuid, address_id uuid, service_area_id uuid,
  interval_start timestamptz, interval_end timestamptz, interval_source text
)
language sql stable security definer set search_path = ''
as $$
  with visits as (
    select occurrence.id, occurrence.booking_id, occurrence.service_date,
      occurrence.start_time, occurrence.end_time, occurrence.status,
      occurrence.assigned_cook_id, booking.address_id, address.service_area_id,
      visit.started_at, visit.completed_at,
      visit.started_at is not null and visit.completed_at is not null
        and visit.completed_at > visit.started_at
        and visit.completed_at <= statement_timestamp() as has_actual
    from public.booking_occurrences occurrence
    join public.customer_bookings booking on booking.id = occurrence.booking_id
    join public.customer_addresses address on address.id = booking.address_id
    left join public.booking_visits visit on visit.occurrence_id = occurrence.id
    where occurrence.status in ('planned', 'scheduled', 'completed')
      and (booking.status = 'confirmed'
        or (booking.status = 'cancelled' and (
          occurrence.status = 'completed'
          or (visit.started_at is not null and visit.completed_at is not null
            and visit.completed_at > visit.started_at
            and visit.completed_at <= statement_timestamp())
        )))
  ), intervals as (
    select visits.*,
      case when has_actual then started_at
        else (service_date + start_time) at time zone 'Asia/Kolkata' end as starts,
      case when has_actual then completed_at
        else (service_date + end_time) at time zone 'Asia/Kolkata' end as ends
    from visits
  )
  select intervals.id, intervals.booking_id, intervals.service_date, intervals.start_time,
    intervals.end_time, intervals.status, intervals.assigned_cook_id, intervals.address_id,
    intervals.service_area_id, intervals.starts, intervals.ends,
    case when intervals.has_actual then 'actual' else 'scheduled' end
  from intervals
  where p_date is not null and (
    intervals.service_date = p_date
    or (intervals.has_actual
      and intervals.starts < ((p_date + 1)::timestamp at time zone 'Asia/Kolkata')
      and intervals.ends > (p_date::timestamp at time zone 'Asia/Kolkata'))
  )
  order by intervals.starts, intervals.id;
$$;
revoke all on function public.admin_workforce_occurrences(date) from public, anon, authenticated, service_role;
grant execute on function public.admin_workforce_occurrences(date) to service_role;

create or replace function public.admin_workforce_occurrence_conflicts(p_date date)
returns table (
  cook_id uuid, first_occurrence_id uuid, second_occurrence_id uuid,
  first_start timestamptz, first_end timestamptz, second_start timestamptz,
  second_end timestamptz, first_source text, second_source text,
  first_area_id uuid, second_area_id uuid, conflict_type text, reason text
)
language plpgsql stable security definer set search_path = ''
as $$
declare
  buffer_minutes numeric;
begin
  if p_date is null then raise exception 'Choose a workforce date'; end if;
  select numeric_value into buffer_minutes from public.platform_settings
  where key = 'rise_visit_buffer_minutes';
  if buffer_minutes is null or buffer_minutes not between 0 and 480
    or buffer_minutes <> trunc(buffer_minutes) then
    raise exception 'Travel buffer is not configured';
  end if;
  return query
  with occurrences as (
    select distinct on (o.id) o.*
    from (
      select * from public.admin_workforce_occurrences(p_date - 1)
      union all select * from public.admin_workforce_occurrences(p_date)
      union all select * from public.admin_workforce_occurrences(p_date + 1)
    ) o
    where o.assigned_cook_id is not null
      and (o.status in ('scheduled', 'completed') or o.interval_source = 'actual')
    order by o.id
  ), overlap_pairs as (
    select a.id as first_id, b.id as second_id, 'overlap'::text as kind
    from occurrences a join occurrences b
      on a.assigned_cook_id = b.assigned_cook_id
      and (a.interval_start, a.id) < (b.interval_start, b.id)
      and a.interval_start < b.interval_end and b.interval_start < a.interval_end
  ), sequential as (
    select a.id as first_id, b.id as second_id, 'travel'::text as kind
    from occurrences a join occurrences b
      on a.assigned_cook_id = b.assigned_cook_id
      and a.interval_end <= b.interval_start
      and not exists (
        select 1 from occurrences nearer
        where nearer.assigned_cook_id = a.assigned_cook_id
          and nearer.id <> a.id and nearer.id <> b.id
          and nearer.interval_start >= a.interval_end
          and nearer.interval_start < b.interval_start
      )
      and not public.booking_travel_leg_fits(a.address_id, b.address_id,
        b.interval_start - a.interval_end, buffer_minutes::integer)
  ), pairs as (
    select * from overlap_pairs union all select * from sequential
  )
  select a.assigned_cook_id, a.id, b.id, a.interval_start, a.interval_end,
    b.interval_start, b.interval_end, a.interval_source, b.interval_source,
    a.service_area_id, b.service_area_id, pairs.kind,
    case when pairs.kind = 'overlap' then 'Visit times overlap'
      when a.address_id <> b.address_id and route.travel_minutes is null
        then 'Travel time is unavailable'
      else 'Not enough time for travel and the required buffer' end
  from pairs
  join occurrences a on a.id = pairs.first_id
  join occurrences b on b.id = pairs.second_id
  left join public.locality_travel_times route
    on route.from_service_area_id = a.service_area_id
    and route.to_service_area_id = b.service_area_id
  where (a.interval_start < ((p_date + 1)::timestamp at time zone 'Asia/Kolkata')
      and a.interval_end > (p_date::timestamp at time zone 'Asia/Kolkata'))
    or (b.interval_start < ((p_date + 1)::timestamp at time zone 'Asia/Kolkata')
      and b.interval_end > (p_date::timestamp at time zone 'Asia/Kolkata'))
  order by a.interval_start, a.id, b.interval_start, b.id;
end;
$$;
revoke all on function public.admin_workforce_occurrence_conflicts(date) from public, anon, authenticated, service_role;
grant execute on function public.admin_workforce_occurrence_conflicts(date) to service_role;

alter function public.find_available_cooks_for_occurrence(uuid, uuid)
  rename to find_available_cooks_before_actual_occurrence_times;
revoke all on function public.find_available_cooks_before_actual_occurrence_times(uuid, uuid)
  from public, anon, authenticated, service_role;

create or replace function public.find_available_cooks_for_occurrence(p_booking_id uuid, p_occurrence_id uuid)
returns table (
  occurrence_id uuid, service_date date, start_time time, duration_minutes integer,
  id uuid, display_name text, supported_cuisines text[], service_postal_codes text[],
  available_weekdays smallint[], available_from time, available_to time
)
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.booking_occurrences occurrence
    join public.customer_bookings booking on booking.id = occurrence.booking_id
    where occurrence.id = p_occurrence_id and occurrence.booking_id = p_booking_id
      and occurrence.status in ('planned', 'scheduled') and booking.status = 'confirmed'
  ) then
    raise exception 'Occurrence not found or booking unavailable';
  end if;
  return query select candidate.*
  from public.find_available_cooks_before_actual_occurrence_times(p_booking_id, p_occurrence_id) candidate
  join public.booking_occurrences target on target.id = p_occurrence_id and target.booking_id = p_booking_id
  join public.customer_bookings booking on booking.id = target.booking_id
  join public.platform_settings buffer on buffer.key = 'rise_visit_buffer_minutes'
  where not exists (
    select 1 from (
      select * from public.admin_workforce_occurrences(target.service_date - 1)
      union all select * from public.admin_workforce_occurrences(target.service_date)
      union all select * from public.admin_workforce_occurrences(target.service_date + 1)
    ) actual
    where actual.id <> target.id and actual.assigned_cook_id = candidate.id
      and actual.interval_source = 'actual'
      and (
        (actual.interval_start < ((target.service_date + target.end_time) at time zone 'Asia/Kolkata')
          and actual.interval_end > ((target.service_date + target.start_time) at time zone 'Asia/Kolkata'))
        or (actual.interval_end <= ((target.service_date + target.start_time) at time zone 'Asia/Kolkata')
          and not public.booking_travel_leg_fits(actual.address_id, booking.address_id,
            ((target.service_date + target.start_time) at time zone 'Asia/Kolkata') - actual.interval_end,
            buffer.numeric_value::integer))
        or (actual.interval_start >= ((target.service_date + target.end_time) at time zone 'Asia/Kolkata')
          and not public.booking_travel_leg_fits(booking.address_id, actual.address_id,
            actual.interval_start - ((target.service_date + target.end_time) at time zone 'Asia/Kolkata'),
            buffer.numeric_value::integer))
      )
  );
end;
$$;
revoke all on function public.find_available_cooks_for_occurrence(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.find_available_cooks_for_occurrence(uuid, uuid) to service_role;

commit;
