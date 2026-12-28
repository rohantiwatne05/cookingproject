begin;

alter table public.customer_addresses
  add column service_area_id uuid references public.service_areas(id) on delete restrict;

grant insert (service_area_id), update (service_area_id)
  on public.customer_addresses to authenticated;

create function public.validate_customer_address_locality()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.service_area_id is null then
    return new;
  end if;

  if tg_op = 'UPDATE' and row(new.service_area_id, new.postal_code, new.city, new.state)
    is not distinct from row(old.service_area_id, old.postal_code, old.city, old.state) then
    return new;
  end if;

  if not exists (
    select 1 from public.service_areas as area
    where area.id = new.service_area_id and area.is_active
      and area.postal_codes @> array[new.postal_code]
      and lower(btrim(area.city)) = lower(btrim(new.city))
      and lower(btrim(area.state)) = lower(btrim(new.state))
  ) then
    raise exception 'Choose an active locality matching this address';
  end if;
  return new;
end;
$$;

revoke all on function public.validate_customer_address_locality() from public, anon, authenticated;

create trigger customer_address_locality_check
  before insert or update of service_area_id, postal_code, city, state
  on public.customer_addresses
  for each row execute function public.validate_customer_address_locality();

create or replace function public.find_available_cooks_internal(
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

commit;
