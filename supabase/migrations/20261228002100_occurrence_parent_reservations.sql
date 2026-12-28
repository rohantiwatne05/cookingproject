begin;

create index booking_occurrence_assignment_audit_booking_id_idx
  on public.booking_occurrence_assignment_audit (booking_id);

create function public.legacy_parent_reservation_required(p_booking_id uuid, p_date date)
returns boolean language sql stable security definer set search_path = ''
as $$
  select not exists (
    select 1 from public.customer_bookings booking
    join public.booking_occurrences occurrence on occurrence.booking_id = booking.id
    where booking.id = p_booking_id
      and occurrence.service_date = coalesce(p_date,
        case when booking.schedule_type = 'one_time' then booking.service_date end)
  ) or exists (
    select 1 from public.booking_visits
    where booking_id = p_booking_id and occurrence_id is null
  ) or exists (
    select 1 from public.booking_occurrence_assignments where booking_id = p_booking_id
  ) or exists (
    select 1 from public.booking_occurrence_assignment_audit where booking_id = p_booking_id
  ) or exists (
    select 1 from public.recurring_occurrence_exceptions
    where booking_id = p_booking_id and status = 'open'
  );
$$;
revoke all on function public.legacy_parent_reservation_required(uuid, date)
  from public, anon, authenticated, service_role;

-- Classification is exposed only through the server's service-role client.
drop function if exists public.admin_workforce_legacy_parent_ids(uuid[]);
create function public.admin_workforce_legacy_parent_ids(p_booking_ids uuid[], p_date date)
returns table (booking_id uuid)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if p_booking_ids is null or p_date is null then
    raise exception 'Choose a workforce date and bookings';
  end if;
  return query select booking.id from public.customer_bookings booking
    where booking.id = any(p_booking_ids)
      and public.legacy_parent_reservation_required(booking.id, p_date)
    order by booking.id;
end;
$$;
revoke all on function public.admin_workforce_legacy_parent_ids(uuid[], date)
  from public, anon, authenticated, service_role;
grant execute on function public.admin_workforce_legacy_parent_ids(uuid[], date) to service_role;

create or replace function public.find_available_cooks_before_documents(
  p_address_id uuid,
  p_cuisine text,
  p_schedule_type text,
  p_service_date date,
  p_subscription_start_date date,
  p_weekdays smallint[],
  p_start_time time,
  p_end_time time,
  p_exclude_booking_id uuid
)
returns table (
  id uuid,
  display_name text,
  supported_cuisines text[],
  service_postal_codes text[],
  available_weekdays smallint[],
  available_from time,
  available_to time
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  requested_postal_code text;
  requested_locality uuid;
  requested_frequency text;
  requested_weekdays smallint[];
  local_now timestamptz := now();
begin
  if current_user_id is null then
    raise exception 'Authentication required';
  end if;
  if p_cuisine is not null and p_cuisine not in (
    'North Indian', 'South Indian', 'Maharashtrian', 'Gujarati',
    'Punjabi', 'Bengali', 'Other'
  ) then
    raise exception 'Cuisine is not supported';
  end if;
  if p_start_time is null or p_end_time is null or p_start_time >= p_end_time then
    raise exception 'Invalid service time';
  end if;

  if p_schedule_type = 'one_time' then
    if p_service_date is null
      or p_service_date < (local_now at time zone 'Asia/Kolkata')::date
      or ((p_service_date + p_start_time) at time zone 'Asia/Kolkata') <= local_now
      or p_subscription_start_date is not null
      or p_weekdays is not null
    then
      raise exception 'Choose a future start time for a one-time booking';
    end if;
    requested_frequency := 'one_time';
    requested_weekdays := array[extract(isodow from p_service_date)::smallint];
  elsif p_schedule_type = 'recurring' then
    if p_service_date is not null
      or p_subscription_start_date is null
      or p_subscription_start_date < (local_now at time zone 'Asia/Kolkata')::date
    then
      raise exception 'Choose a valid recurring start date';
    end if;

    if p_weekdays is null then
      requested_frequency := 'monthly';
      requested_weekdays := array[1, 2, 3, 4, 5, 6, 7]::smallint[];
    else
      requested_frequency := 'weekly';
      if cardinality(p_weekdays) = 0
        or not (p_weekdays <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[])
        or cardinality(p_weekdays) <> (
          select count(distinct weekday)::integer from unnest(p_weekdays) as weekday
        )
      then
        raise exception 'Choose a valid weekly schedule';
      end if;

      if p_weekdays <> array[1, 2, 3, 4, 5]::smallint[]
        and p_weekdays <> array[6, 7]::smallint[]
        and not (
          p_exclude_booking_id is not null
          and exists (
            select 1 from public.customer_bookings as existing
            where existing.id = p_exclude_booking_id
              and existing.customer_id = current_user_id
              and existing.status = 'confirmed'
              and existing.recurrence_frequency = 'weekly'
              and existing.weekdays = p_weekdays
          )
        )
      then
        raise exception 'Choose weekdays or weekends';
      end if;
      requested_weekdays := p_weekdays;
    end if;
  else
    raise exception 'Choose a valid schedule type';
  end if;

  select address.postal_code, address.service_area_id
  into requested_postal_code, requested_locality
  from public.customer_addresses as address
  where address.id = p_address_id and address.user_id = current_user_id
  for share;

  if requested_postal_code is null then
    raise exception 'Customer address not found';
  end if;
  perform 1 from public.customer_addresses as address
  join public.service_areas as area on area.id = address.service_area_id
  where address.id = p_address_id and address.user_id = current_user_id
    and area.is_active and area.postal_codes @> array[address.postal_code]
    and lower(btrim(area.city)) = lower(btrim(address.city))
    and lower(btrim(area.state)) = lower(btrim(address.state))
  for share of area;
  if requested_locality is null or not found then
    raise exception 'Choose an active locality for this address before booking';
  end if;
  if not public.is_booking_service_area_ready(requested_postal_code) then
    raise exception 'This PIN code is not enabled for bookings yet';
  end if;
  if p_exclude_booking_id is not null and not exists (
    select 1 from public.customer_bookings as booking
    where booking.id = p_exclude_booking_id
      and booking.customer_id = current_user_id
      and booking.status = 'confirmed'
  ) then
    raise exception 'Booking not found or no longer active';
  end if;

  return query
  select cook.id, cook.display_name, cook.supported_cuisines,
    cook.service_postal_codes, cook.available_weekdays,
    cook.available_from, cook.available_to
  from public.cook_profiles as cook
  where cook.is_active
    and exists (
      select 1 from public.cook_service_areas as primary_coverage
      join public.service_areas as primary_area on primary_area.id = primary_coverage.service_area_id
      where primary_coverage.cook_id = cook.id
        and primary_coverage.service_area_id = cook.primary_service_area_id
        and primary_area.is_active
      for share of primary_area
    )
    and exists (
      select 1 from public.cook_service_areas as coverage
      where coverage.cook_id = cook.id and coverage.service_area_id = requested_locality
    )
    and (p_cuisine is null or cook.supported_cuisines @> array[p_cuisine])
    and cook.service_postal_codes @> array[requested_postal_code]
    and cook.available_weekdays @> requested_weekdays
    and cook.evening_available_from is not null
    and (
      (cook.available_from <= p_start_time and cook.available_to >= p_end_time)
      or (cook.evening_available_from <= p_start_time and cook.evening_available_to >= p_end_time)
    )
    and not exists (
      select 1 from public.customer_bookings as booking
      where booking.cook_id = cook.id
        and booking.status = 'confirmed'
        and public.legacy_parent_reservation_required(booking.id,
          case when p_schedule_type = 'one_time' then p_service_date else booking.service_date end)
        and booking.id is distinct from p_exclude_booking_id
        and booking.start_time < p_end_time
        and booking.end_time > p_start_time
        and (
          (p_schedule_type = 'one_time' and booking.schedule_type = 'one_time'
            and booking.service_date = p_service_date)
          or (p_schedule_type = 'one_time' and booking.schedule_type = 'recurring'
            and booking.recurrence_frequency = 'weekly'
            and booking.subscription_start_date <= p_service_date
            and extract(isodow from p_service_date)::smallint = any(booking.weekdays))
          or (p_schedule_type = 'one_time' and booking.schedule_type = 'recurring'
            and booking.recurrence_frequency = 'monthly'
            and p_service_date >= booking.subscription_start_date
            and public.monthly_recurrence_date(booking.subscription_start_date,
              ((extract(year from p_service_date)::integer
                - extract(year from booking.subscription_start_date)::integer) * 12
                + extract(month from p_service_date)::integer
                - extract(month from booking.subscription_start_date)::integer)) = p_service_date)
          or (booking.schedule_type = 'one_time' and p_schedule_type = 'recurring'
            and requested_frequency = 'weekly'
            and booking.service_date >= p_subscription_start_date
            and extract(isodow from booking.service_date)::smallint = any(p_weekdays))
          or (booking.schedule_type = 'one_time' and p_schedule_type = 'recurring'
            and requested_frequency = 'monthly'
            and booking.service_date >= p_subscription_start_date
            and public.monthly_recurrence_date(p_subscription_start_date,
              ((extract(year from booking.service_date)::integer
                - extract(year from p_subscription_start_date)::integer) * 12
                + extract(month from booking.service_date)::integer
                - extract(month from p_subscription_start_date)::integer)) = booking.service_date)
          or (p_schedule_type = 'recurring' and booking.schedule_type = 'recurring'
            and requested_frequency = 'weekly' and booking.recurrence_frequency = 'weekly'
            and booking.weekdays && p_weekdays)
          or (p_schedule_type = 'recurring' and booking.schedule_type = 'recurring'
            and requested_frequency = 'monthly' and booking.recurrence_frequency = 'monthly'
            and (extract(day from p_subscription_start_date)::integer
                = extract(day from booking.subscription_start_date)::integer
              or least(extract(day from p_subscription_start_date)::integer,
                extract(day from booking.subscription_start_date)::integer) >= 28))
          or (p_schedule_type = 'recurring' and booking.schedule_type = 'recurring'
            and requested_frequency <> booking.recurrence_frequency)
        )
    )
  order by cook.display_name, cook.id;
end;
$$;

create or replace function public.find_available_cooks_before_occurrence_assignments(
  p_address_id uuid, p_cuisine text, p_schedule_type text, p_service_date date,
  p_subscription_start_date date, p_weekdays smallint[], p_start_time time,
  p_end_time time, p_exclude_booking_id uuid
)
returns table (
  id uuid, display_name text, supported_cuisines text[], service_postal_codes text[],
  available_weekdays smallint[], available_from time, available_to time
)
language plpgsql security definer set search_path = ''
as $$
declare
  travel_buffer numeric;
begin
  lock table public.locality_travel_times in share mode;
  select numeric_value into travel_buffer
  from public.platform_settings where key = 'rise_visit_buffer_minutes' for share;
  if travel_buffer is null or travel_buffer not between 0 and 480
    or travel_buffer <> trunc(travel_buffer) then
    raise exception 'Travel buffer is not configured';
  end if;

  return query
  select available.*
  from public.find_available_cooks_before_travel(
    p_address_id, p_cuisine, p_schedule_type, p_service_date,
    p_subscription_start_date, p_weekdays, p_start_time, p_end_time, p_exclude_booking_id
  ) as available
  where not exists (
    select 1
    from public.customer_bookings as booking
    where booking.cook_id = available.id and booking.status = 'confirmed'
      and public.legacy_parent_reservation_required(booking.id,
        case when p_schedule_type = 'one_time' then p_service_date else booking.service_date end)
      and booking.id is distinct from p_exclude_booking_id
      and (
        (p_schedule_type = 'one_time' and public.leave_matches_schedule(
          p_service_date, booking.schedule_type, booking.service_date,
          booking.subscription_start_date, booking.weekdays))
        or (p_schedule_type = 'recurring' and booking.schedule_type = 'one_time'
          and public.leave_matches_schedule(booking.service_date, p_schedule_type, null,
            p_subscription_start_date, p_weekdays))
        or (p_schedule_type = 'recurring' and booking.schedule_type = 'recurring'
          and (
            (p_weekdays is not null and booking.weekdays is not null
              and p_weekdays && booking.weekdays)
            or (p_weekdays is null and booking.weekdays is null
              and (extract(day from p_subscription_start_date) = extract(day from booking.subscription_start_date)
                or least(extract(day from p_subscription_start_date),
                  extract(day from booking.subscription_start_date)) >= 28))
            or ((p_weekdays is null) <> (booking.weekdays is null))
          ))
      )
      and (
        (booking.end_time <= p_start_time and not public.booking_travel_leg_fits(
          booking.address_id, p_address_id, p_start_time - booking.end_time, travel_buffer::integer))
        or (booking.start_time >= p_end_time and not public.booking_travel_leg_fits(
          p_address_id, booking.address_id, booking.start_time - p_end_time, travel_buffer::integer))
      )
      and not exists (
        select 1 from public.customer_bookings as nearer
        where nearer.cook_id = booking.cook_id and nearer.status = 'confirmed'
          and public.legacy_parent_reservation_required(nearer.id,
            case when p_schedule_type = 'one_time' then p_service_date else booking.service_date end)
          and nearer.id is distinct from p_exclude_booking_id and nearer.id <> booking.id
          and ((booking.end_time <= p_start_time and nearer.end_time > booking.end_time
                  and nearer.end_time <= p_start_time)
            or (booking.start_time >= p_end_time and nearer.start_time < booking.start_time
                  and nearer.start_time >= p_end_time))
          and (
            (not (p_schedule_type = 'recurring' and booking.schedule_type = 'recurring')
              and public.leave_matches_schedule(
                case when p_schedule_type = 'one_time' then p_service_date else booking.service_date end,
                nearer.schedule_type, nearer.service_date, nearer.subscription_start_date, nearer.weekdays))
            or (
              p_schedule_type = 'recurring' and booking.schedule_type = 'recurring'
              and nearer.schedule_type = 'recurring'
              and nearer.subscription_start_date <= greatest(p_subscription_start_date, booking.subscription_start_date)
              and (
                (booking.weekdays is not null and nearer.weekdays is not null
                  and not exists (
                    select 1 from unnest(booking.weekdays) as weekday(day)
                    where (p_weekdays is null or weekday.day = any(p_weekdays))
                      and not (weekday.day = any(nearer.weekdays))
                  ))
                or (booking.weekdays is null and nearer.weekdays is null
                  and extract(day from booking.subscription_start_date) = extract(day from nearer.subscription_start_date))
                or (p_weekdays is null and nearer.weekdays is null
                  and extract(day from p_subscription_start_date) = extract(day from nearer.subscription_start_date))
                or (booking.weekdays is null and nearer.weekdays is not null
                  and coalesce(p_weekdays, array[1,2,3,4,5,6,7]::smallint[]) <@ nearer.weekdays)
              )
            )
          )
      )
  );
end;
$$;

create or replace function public.find_available_cooks_before_cross_model(
  p_address_id uuid, p_cuisine text, p_schedule_type text, p_service_date date,
  p_subscription_start_date date, p_weekdays smallint[], p_start_time time,
  p_end_time time, p_exclude_booking_id uuid
)
returns table (
  id uuid, display_name text, supported_cuisines text[], service_postal_codes text[],
  available_weekdays smallint[], available_from time, available_to time
)
language sql security definer set search_path = ''
as $$
  select available.*
  from public.find_available_cooks_before_occurrence_assignments(
    p_address_id, p_cuisine, p_schedule_type, p_service_date, p_subscription_start_date,
    p_weekdays, p_start_time, p_end_time, p_exclude_booking_id
  ) as available
  where not exists (
    select 1
    from public.booking_occurrence_assignments as assignment
    join public.customer_bookings as booking on booking.id = assignment.booking_id
    join public.platform_settings as buffer on buffer.key = 'rise_visit_buffer_minutes'
    where assignment.assigned_cook_id = available.id
      and assignment.status = 'reassigned' and booking.status = 'confirmed'
      and public.legacy_parent_reservation_required(booking.id, assignment.service_date)
      and booking.id is distinct from p_exclude_booking_id
      and public.leave_matches_schedule(assignment.service_date, p_schedule_type,
        p_service_date, p_subscription_start_date, p_weekdays)
      and (
        (booking.start_time < p_end_time and booking.end_time > p_start_time)
        or (booking.end_time <= p_start_time and not public.booking_travel_leg_fits(
          booking.address_id, p_address_id, p_start_time - booking.end_time, buffer.numeric_value::integer))
        or (booking.start_time >= p_end_time and not public.booking_travel_leg_fits(
          p_address_id, booking.address_id, booking.start_time - p_end_time, buffer.numeric_value::integer))
      )
  )
  and not exists (
    select 1
    from public.booking_occurrence_assignments as away
    join public.customer_bookings as away_booking on away_booking.id = away.booking_id
    join public.platform_settings as buffer on buffer.key = 'rise_visit_buffer_minutes'
    where away.original_cook_id = available.id and away.status = 'reassigned'
      and away_booking.status = 'confirmed'
      and public.legacy_parent_reservation_required(away_booking.id, away.service_date)
      and away.booking_id is distinct from p_exclude_booking_id
      and public.leave_matches_schedule(away.service_date, p_schedule_type,
        p_service_date, p_subscription_start_date, p_weekdays)
      and exists (
        select 1 from public.customer_bookings as actual
        left join public.booking_occurrence_assignments as actual_assignment
          on actual_assignment.booking_id = actual.id and actual_assignment.service_date = away.service_date
        where actual.status = 'confirmed' and actual.id is distinct from p_exclude_booking_id
          and public.legacy_parent_reservation_required(actual.id, away.service_date)
          and coalesce(actual_assignment.assigned_cook_id, actual.cook_id) = available.id
          and public.leave_matches_schedule(away.service_date, actual.schedule_type,
            actual.service_date, actual.subscription_start_date, actual.weekdays)
          and (
            (actual.start_time < p_end_time and actual.end_time > p_start_time)
            or (
              ((actual.end_time <= p_start_time and not public.booking_travel_leg_fits(
                  actual.address_id, p_address_id, p_start_time - actual.end_time, buffer.numeric_value::integer))
               or (actual.start_time >= p_end_time and not public.booking_travel_leg_fits(
                  p_address_id, actual.address_id, actual.start_time - p_end_time, buffer.numeric_value::integer)))
              and not exists (
                select 1 from public.customer_bookings as nearer
                left join public.booking_occurrence_assignments as nearer_assignment
                  on nearer_assignment.booking_id = nearer.id and nearer_assignment.service_date = away.service_date
                where nearer.status = 'confirmed' and nearer.id is distinct from p_exclude_booking_id
                  and public.legacy_parent_reservation_required(nearer.id, away.service_date)
                  and nearer.id <> actual.id
                  and coalesce(nearer_assignment.assigned_cook_id, nearer.cook_id) = available.id
                  and public.leave_matches_schedule(away.service_date, nearer.schedule_type,
                    nearer.service_date, nearer.subscription_start_date, nearer.weekdays)
                  and ((actual.end_time <= p_start_time and nearer.end_time > actual.end_time
                        and nearer.end_time <= p_start_time)
                    or (actual.start_time >= p_end_time and nearer.start_time < actual.start_time
                        and nearer.start_time >= p_end_time))
              )
            )
          )
      )
  );
$$;

create or replace function public.find_available_cooks_cross_model(
  p_address_id uuid, p_cuisine text, p_schedule_type text, p_service_date date,
  p_subscription_start_date date, p_weekdays smallint[], p_start_time time,
  p_end_time time, p_exclude_booking_id uuid, p_exclude_occurrence_id uuid
)
returns table (
  id uuid, display_name text, supported_cuisines text[], service_postal_codes text[],
  available_weekdays smallint[], available_from time, available_to time
)
language sql security definer set search_path = ''
as $$
  select candidate.*
  from public.find_available_cooks_before_cross_model(
    p_address_id, p_cuisine, p_schedule_type, p_service_date,
    p_subscription_start_date, p_weekdays, p_start_time, p_end_time,
    p_exclude_booking_id
  ) as candidate
  where not exists (
    select 1
    from public.booking_occurrences as occurrence
    join public.customer_bookings as booking on booking.id = occurrence.booking_id
    join public.platform_settings as buffer on buffer.key = 'rise_visit_buffer_minutes'
    where occurrence.assigned_cook_id = candidate.id
      and occurrence.status in ('scheduled', 'completed')
      and booking.status = 'confirmed'
      and occurrence.id is distinct from p_exclude_occurrence_id
      and public.leave_matches_schedule(
        occurrence.service_date, p_schedule_type, p_service_date,
        p_subscription_start_date, p_weekdays
      )
      and (
        (occurrence.start_time < p_end_time and occurrence.end_time > p_start_time)
        or (
          (
            (occurrence.end_time <= p_start_time and not public.booking_travel_leg_fits(
              booking.address_id, p_address_id, p_start_time - occurrence.end_time,
              buffer.numeric_value::integer))
            or (occurrence.start_time >= p_end_time and not public.booking_travel_leg_fits(
              p_address_id, booking.address_id, occurrence.start_time - p_end_time,
              buffer.numeric_value::integer))
          )
          and not exists (
            select 1
            from public.customer_bookings as nearer
            left join public.booking_occurrence_assignments as assignment
              on assignment.booking_id = nearer.id
              and assignment.service_date = occurrence.service_date
            where nearer.status = 'confirmed'
              and public.legacy_parent_reservation_required(nearer.id, occurrence.service_date)
              and nearer.id is distinct from p_exclude_booking_id
              and coalesce(assignment.assigned_cook_id, nearer.cook_id) = candidate.id
              and public.booking_visit_matches_schedule(nearer.id, occurrence.service_date)
              and (
                (occurrence.end_time <= p_start_time
                  and nearer.end_time > occurrence.end_time and nearer.end_time <= p_start_time)
                or (occurrence.start_time >= p_end_time
                  and nearer.start_time < occurrence.start_time and nearer.start_time >= p_end_time)
              )
          )
          and not exists (
            select 1
            from public.booking_occurrences as nearer
            join public.customer_bookings as nearer_booking on nearer_booking.id = nearer.booking_id
            where nearer.id <> occurrence.id
              and nearer.id is distinct from p_exclude_occurrence_id
              and nearer.service_date = occurrence.service_date
              and nearer.assigned_cook_id = candidate.id
              and nearer.status in ('scheduled', 'completed')
              and nearer_booking.status = 'confirmed'
              and (
                (occurrence.end_time <= p_start_time
                  and nearer.end_time > occurrence.end_time and nearer.end_time <= p_start_time)
                or (occurrence.start_time >= p_end_time
                  and nearer.start_time < occurrence.start_time and nearer.start_time >= p_end_time)
              )
          )
        )
      )
  );
$$;

create or replace function public.find_available_cooks_before_cancelled_occurrences(
  p_booking_id uuid, p_occurrence_id uuid
)
returns table (
  occurrence_id uuid, service_date date, start_time time, duration_minutes integer,
  id uuid, display_name text, supported_cuisines text[], service_postal_codes text[],
  available_weekdays smallint[], available_from time, available_to time
)
language plpgsql security definer set search_path = ''
as $$
declare
  booking public.customer_bookings%rowtype;
  occurrence public.booking_occurrences%rowtype;
  saved_subject text := current_setting('request.jwt.claim.sub', true);
  travel_buffer numeric;
begin
  select b.* into booking from public.customer_bookings b
    where b.id = p_booking_id and b.status = 'confirmed' for share;
  if not found then raise exception 'Occurrence not found or booking unavailable'; end if;
  select o.* into occurrence from public.booking_occurrences o
    where o.id = p_occurrence_id and o.booking_id = booking.id
      and o.status in ('planned', 'scheduled') for share;
  if not found then raise exception 'Occurrence not found or booking unavailable'; end if;
  select numeric_value into travel_buffer from public.platform_settings
    where key = 'rise_visit_buffer_minutes' for share;
  if travel_buffer is null or travel_buffer not between 0 and 480
    or travel_buffer <> trunc(travel_buffer) then
    raise exception 'Travel buffer is not configured';
  end if;
  perform set_config('request.jwt.claim.sub', booking.customer_id::text, true);
  begin
    return query
    with busy as (
      select coalesce(a.assigned_cook_id, b.cook_id) as cook_id,
        b.address_id, b.start_time, b.end_time
      from public.customer_bookings b
      left join public.booking_occurrence_assignments a
        on a.booking_id = b.id and a.service_date = occurrence.service_date
      where b.status = 'confirmed'
        and public.legacy_parent_reservation_required(b.id, occurrence.service_date)
        and public.booking_visit_matches_schedule(b.id, occurrence.service_date)
      union all
      select o.assigned_cook_id, b.address_id, o.start_time, o.end_time
      from public.booking_occurrences o
      join public.customer_bookings b on b.id = o.booking_id
      where o.id <> occurrence.id and o.service_date = occurrence.service_date
        and o.status in ('scheduled', 'completed')
        and o.assigned_cook_id is not null and b.status = 'confirmed'
    )
    select occurrence.id, occurrence.service_date, occurrence.start_time,
      occurrence.duration_minutes, candidate.id, candidate.display_name,
      candidate.supported_cuisines, candidate.service_postal_codes,
      candidate.available_weekdays, candidate.available_from, candidate.available_to
    from public.find_available_cooks_cross_model(
      booking.address_id, booking.cuisine, 'one_time', occurrence.service_date,
      null, null, occurrence.start_time, occurrence.end_time, booking.id, occurrence.id
    ) candidate
    left join lateral (
      select max(busy.end_time) as end_time from busy
      where busy.cook_id = candidate.id and busy.end_time <= occurrence.start_time
    ) previous on true
    left join lateral (
      select min(busy.start_time) as start_time from busy
      where busy.cook_id = candidate.id and busy.start_time >= occurrence.end_time
    ) following on true
    where not exists (
      select 1 from busy where busy.cook_id = candidate.id
        and busy.start_time < occurrence.end_time and busy.end_time > occurrence.start_time
    )
    and not exists (
      select 1 from busy where busy.cook_id = candidate.id and busy.end_time = previous.end_time
        and not public.booking_travel_leg_fits(busy.address_id, booking.address_id,
          occurrence.start_time - busy.end_time, travel_buffer::integer)
    )
    and not exists (
      select 1 from busy where busy.cook_id = candidate.id and busy.start_time = following.start_time
        and not public.booking_travel_leg_fits(booking.address_id, busy.address_id,
          busy.start_time - occurrence.end_time, travel_buffer::integer)
    )
    and (not exists (
      select 1 from jsonb_array_elements(booking.selected_items) item
      where item->>'dietaryType' = 'non_vegetarian'
    ) or exists (
      select 1 from public.cook_profiles cook where cook.id = candidate.id and cook.can_cook_non_veg
    ));
  exception when others then
    perform set_config('request.jwt.claim.sub', coalesce(saved_subject, ''), true);
    raise;
  end;
  perform set_config('request.jwt.claim.sub', coalesce(saved_subject, ''), true);
end;
$$;

comment on function public.assign_booking_occurrence(uuid, uuid, date, uuid, uuid, text) is
  'Service-role only; the server authorizes the administrator. Individual visits replace occurrence-only parent reservations on represented dates; legacy history remains protected.';

drop function if exists public.legacy_parent_reservation_required(uuid);

commit;
