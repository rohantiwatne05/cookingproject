begin;

create or replace function public.find_available_cooks_internal(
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
      and not exists (
        select 1 from public.customer_bookings as nearer
        where nearer.cook_id = booking.cook_id and nearer.status = 'confirmed'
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

commit;
