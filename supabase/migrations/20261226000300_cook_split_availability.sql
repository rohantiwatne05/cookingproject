begin;

alter table public.cook_profiles
  add column evening_available_from time,
  add column evening_available_to time,
  add constraint cook_profiles_split_availability_check check (
    (evening_available_from is null and evening_available_to is null)
    or (
      evening_available_from is not null and evening_available_to is not null
      and available_from >= time '06:00' and available_to <= time '16:00'
      and available_from < available_to
      and evening_available_from >= time '16:00'
      and evening_available_to <= time '21:00'
      and evening_available_from < evening_available_to
      and (available_to - available_from)
        + (evening_available_to - evening_available_from) <= interval '8 hours'
    )
  );

drop function public.update_cook_availability(text[], smallint[], time, time);

create function public.update_cook_availability(
  p_service_postal_codes text[],
  p_available_weekdays smallint[],
  p_available_from time,
  p_available_to time,
  p_evening_from time,
  p_evening_to time
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  cook_id uuid := auth.uid();
begin
  if cook_id is null then
    raise exception 'Authentication required';
  end if;
  if not public.is_valid_cook_postal_codes(p_service_postal_codes)
    or cardinality(p_service_postal_codes) > 20
    or cardinality(p_service_postal_codes) <> (
      select count(distinct postal_code)::integer
      from unnest(p_service_postal_codes) as postal_code
    )
  then
    raise exception 'Choose valid, unique service PIN codes';
  end if;
  if p_available_weekdays is null
    or cardinality(p_available_weekdays) not between 1 and 7
    or not (p_available_weekdays <@ array[1,2,3,4,5,6,7]::smallint[])
    or cardinality(p_available_weekdays) <> (
      select count(distinct weekday)::integer
      from unnest(p_available_weekdays) as weekday
    )
    or p_available_from is null or p_available_to is null
    or p_evening_from is null or p_evening_to is null
    or p_available_from < time '06:00' or p_available_to > time '16:00'
    or p_available_from >= p_available_to
    or p_evening_from < time '16:00' or p_evening_to > time '21:00'
    or p_evening_from >= p_evening_to
    or (p_available_to - p_available_from) + (p_evening_to - p_evening_from)
      > interval '8 hours'
  then
    raise exception 'Choose valid morning and evening hours totaling at most 8 hours';
  end if;

  perform 1 from public.cook_profiles
  where id = cook_id and is_active
  for update;
  if not found then
    raise exception 'Approved cook profile not found';
  end if;

  update public.cook_applications
  set service_postal_codes = p_service_postal_codes,
      available_weekdays = p_available_weekdays,
      available_from = p_available_from,
      available_to = p_available_to
  where user_id = cook_id and status = 'approved';
  if not found then
    raise exception 'Approved cook application not found';
  end if;

  update public.cook_profiles
  set service_postal_codes = p_service_postal_codes,
      available_weekdays = p_available_weekdays,
      available_from = p_available_from,
      available_to = p_available_to,
      evening_available_from = p_evening_from,
      evening_available_to = p_evening_to
  where id = cook_id;
end;
$$;

revoke all on function public.update_cook_availability(text[], smallint[], time, time, time, time)
  from public, anon;
grant execute on function public.update_cook_availability(text[], smallint[], time, time, time, time)
  to authenticated;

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

  select address.postal_code into requested_postal_code
  from public.customer_addresses as address
  where address.id = p_address_id and address.user_id = current_user_id;

  if requested_postal_code is null then
    raise exception 'Customer address not found';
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

drop function public.get_customer_cook_profiles(uuid[]);

create function public.get_customer_cook_profiles(p_cook_ids uuid[])
returns table (
  id uuid, display_name text, supported_cuisines text[], service_postal_codes text[],
  available_weekdays smallint[], available_from time, available_to time,
  evening_available_from time, evening_available_to time,
  can_cook_non_veg boolean, experience_years smallint, bio text, completed_visits bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  return query
  select cook.id, cook.display_name, cook.supported_cuisines,
    cook.service_postal_codes, cook.available_weekdays, cook.available_from,
    cook.available_to, cook.evening_available_from, cook.evening_available_to,
    cook.can_cook_non_veg, cook.experience_years, cook.bio,
    count(booking.id) filter (
      where booking.status = 'confirmed' and booking.schedule_type = 'one_time'
        and (booking.service_date + booking.end_time) at time zone 'Asia/Kolkata' < now()
    )
  from public.cook_profiles as cook
  left join public.customer_bookings as booking on booking.cook_id = cook.id
  where cook.is_active
    and cook.id = any(coalesce(p_cook_ids, array[]::uuid[]))
  group by cook.id
  order by cook.display_name, cook.id;
end;
$$;

revoke all on function public.get_customer_cook_profiles(uuid[]) from public, anon;
grant execute on function public.get_customer_cook_profiles(uuid[]) to authenticated;

commit;
