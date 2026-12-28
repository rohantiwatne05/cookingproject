begin;

create table public.locality_travel_times (
  from_service_area_id uuid not null references public.service_areas(id) on delete restrict,
  to_service_area_id uuid not null references public.service_areas(id) on delete restrict,
  travel_minutes integer not null check (travel_minutes between 1 and 480),
  updated_at timestamptz not null default now(),
  updated_by uuid not null references auth.users(id) on delete restrict,
  primary key (from_service_area_id, to_service_area_id)
);

alter table public.locality_travel_times enable row level security;
revoke all on public.locality_travel_times from public, anon, authenticated;
grant select on public.locality_travel_times to service_role;

create function public.update_locality_travel_time(
  p_from uuid, p_to uuid, p_minutes integer, p_updated_by uuid
)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if p_from is null or p_to is null or p_updated_by is null
    or (p_minutes is not null and p_minutes not between 1 and 480)
  then
    raise exception 'Choose valid localities and travel minutes';
  end if;
  if p_minutes is null then
    delete from public.locality_travel_times
    where from_service_area_id = p_from and to_service_area_id = p_to;
  else
    perform 1 from public.service_areas where id = p_from and is_active for share;
    if not found then raise exception 'Origin locality is not active'; end if;
    perform 1 from public.service_areas where id = p_to and is_active for share;
    if not found then raise exception 'Destination locality is not active'; end if;
    insert into public.locality_travel_times (
      from_service_area_id, to_service_area_id, travel_minutes, updated_by
    ) values (p_from, p_to, p_minutes, p_updated_by)
    on conflict (from_service_area_id, to_service_area_id) do update
      set travel_minutes = excluded.travel_minutes,
          updated_by = excluded.updated_by, updated_at = now();
  end if;
end;
$$;
revoke all on function public.update_locality_travel_time(uuid, uuid, integer, uuid)
  from public, anon, authenticated;
grant execute on function public.update_locality_travel_time(uuid, uuid, integer, uuid)
  to service_role;

create function public.booking_travel_leg_fits(
  p_from_address uuid, p_to_address uuid, p_gap interval, p_buffer integer
)
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(
    p_gap >= make_interval(mins => p_buffer + case
      when p_from_address = p_to_address then 0
      else (
        select route.travel_minutes
        from public.customer_addresses as origin
        join public.customer_addresses as destination on destination.id = p_to_address
        join public.locality_travel_times as route
          on route.from_service_area_id = origin.service_area_id
          and route.to_service_area_id = destination.service_area_id
        where origin.id = p_from_address
      )
    end),
    false
  );
$$;
revoke all on function public.booking_travel_leg_fits(uuid, uuid, interval, integer)
  from public, anon, authenticated;

alter function public.find_available_cooks_internal(
  uuid, text, text, date, date, smallint[], time, time, uuid
) rename to find_available_cooks_before_travel;
revoke all on function public.find_available_cooks_before_travel(
  uuid, text, text, date, date, smallint[], time, time, uuid
) from public, anon, authenticated;

create function public.find_available_cooks_internal(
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
      and (
        (p_schedule_type = 'recurring' and booking.schedule_type = 'recurring')
        or not exists (
          select 1 from public.customer_bookings as nearer
          where nearer.cook_id = booking.cook_id and nearer.status = 'confirmed'
            and nearer.id is distinct from p_exclude_booking_id and nearer.id <> booking.id
            and public.leave_matches_schedule(
              case when p_schedule_type = 'one_time' then p_service_date else booking.service_date end,
              nearer.schedule_type,
              nearer.service_date, nearer.subscription_start_date, nearer.weekdays)
            and ((booking.end_time <= p_start_time and nearer.end_time > booking.end_time
                    and nearer.end_time <= p_start_time)
              or (booking.start_time >= p_end_time and nearer.start_time < booking.start_time
                    and nearer.start_time >= p_end_time))
        )
      )
  );
end;
$$;
revoke all on function public.find_available_cooks_internal(
  uuid, text, text, date, date, smallint[], time, time, uuid
) from public, anon, authenticated;

commit;
