begin;

alter function public.find_available_cooks_internal(
  uuid, text, text, date, date, smallint[], time, time, uuid
) rename to find_available_cooks_before_cross_model;
revoke all on function public.find_available_cooks_before_cross_model(
  uuid, text, text, date, date, smallint[], time, time, uuid
) from public, anon, authenticated, service_role;

create function public.find_available_cooks_cross_model(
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
revoke all on function public.find_available_cooks_cross_model(
  uuid, text, text, date, date, smallint[], time, time, uuid, uuid
) from public, anon, authenticated, service_role;

create function public.find_available_cooks_internal(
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
  select * from public.find_available_cooks_cross_model(
    p_address_id, p_cuisine, p_schedule_type, p_service_date,
    p_subscription_start_date, p_weekdays, p_start_time, p_end_time,
    p_exclude_booking_id, null
  );
$$;
revoke all on function public.find_available_cooks_internal(
  uuid, text, text, date, date, smallint[], time, time, uuid
) from public, anon, authenticated, service_role;

create or replace function public.find_available_cooks_for_occurrence(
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
  select b.* into booking from public.customer_bookings as b
  where b.id = p_booking_id and b.status = 'confirmed' for share;
  if not found then
    raise exception 'Occurrence not found or booking unavailable';
  end if;
  select o.* into occurrence from public.booking_occurrences as o
  where o.id = p_occurrence_id and o.booking_id = booking.id
    and o.status <> 'completed' for share;
  if not found then
    raise exception 'Occurrence not found or booking unavailable';
  end if;

  select setting.numeric_value into travel_buffer
  from public.platform_settings as setting
  where setting.key = 'rise_visit_buffer_minutes' for share;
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
      from public.customer_bookings as b
      left join public.booking_occurrence_assignments as a
        on a.booking_id = b.id and a.service_date = occurrence.service_date
      where b.status = 'confirmed'
        and public.booking_visit_matches_schedule(b.id, occurrence.service_date)
      union all
      select o.assigned_cook_id, b.address_id, o.start_time, o.end_time
      from public.booking_occurrences as o
      join public.customer_bookings as b on b.id = o.booking_id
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
      null, null, occurrence.start_time, occurrence.end_time, null, occurrence.id
    ) as candidate
    left join lateral (
      select max(busy.end_time) as end_time from busy
      where busy.cook_id = candidate.id and busy.end_time <= occurrence.start_time
    ) as previous on true
    left join lateral (
      select min(busy.start_time) as start_time from busy
      where busy.cook_id = candidate.id and busy.start_time >= occurrence.end_time
    ) as following on true
    where not exists (
      select 1 from busy
      where busy.cook_id = candidate.id
        and busy.start_time < occurrence.end_time
        and busy.end_time > occurrence.start_time
    )
    and not exists (
      select 1 from busy
      where busy.cook_id = candidate.id and busy.end_time = previous.end_time
        and not public.booking_travel_leg_fits(
          busy.address_id, booking.address_id,
          occurrence.start_time - busy.end_time, travel_buffer::integer)
    )
    and not exists (
      select 1 from busy
      where busy.cook_id = candidate.id and busy.start_time = following.start_time
        and not public.booking_travel_leg_fits(
          booking.address_id, busy.address_id,
          busy.start_time - occurrence.end_time, travel_buffer::integer)
    )
    and (
      not exists (
        select 1 from jsonb_array_elements(booking.selected_items) as item
        where item->>'dietaryType' = 'non_vegetarian'
      )
      or exists (
        select 1 from public.cook_profiles as cook
        where cook.id = candidate.id and cook.can_cook_non_veg
      )
    );
  exception when others then
    perform set_config('request.jwt.claim.sub', coalesce(saved_subject, ''), true);
    raise;
  end;
  perform set_config('request.jwt.claim.sub', coalesce(saved_subject, ''), true);
end;
$$;

commit;
