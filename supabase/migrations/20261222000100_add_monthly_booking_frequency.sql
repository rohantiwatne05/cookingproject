begin;

alter table public.customer_bookings
  add column recurrence_frequency text;

update public.customer_bookings
set recurrence_frequency = case
  when schedule_type = 'recurring' then 'weekly'
  else null
end;

alter table public.customer_bookings
  drop constraint if exists customer_bookings_check1,
  drop constraint if exists customer_bookings_subscription_start_date_check;

create function public.maintain_customer_booking_frequency()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.status = 'confirmed' and new.status = 'confirmed' then
    if new.schedule_type is distinct from old.schedule_type
      or new.weekdays is distinct from old.weekdays
      or new.recurrence_frequency is distinct from old.recurrence_frequency
    then
      raise exception 'Keep the existing booking frequency and weekly schedule';
    end if;
  end if;

  if new.schedule_type = 'one_time' then
    new.recurrence_frequency := null;
  elsif new.schedule_type = 'recurring' then
    new.recurrence_frequency := case
      when new.weekdays is null then 'monthly'
      else 'weekly'
    end;
  end if;

  return new;
end;
$$;

create trigger customer_bookings_maintain_frequency
before insert or update on public.customer_bookings
for each row
execute function public.maintain_customer_booking_frequency();

revoke all on function public.maintain_customer_booking_frequency()
  from public, anon, authenticated;

alter table public.customer_bookings
  add constraint customer_bookings_recurrence_frequency_check
  check (
    (
      schedule_type = 'one_time'
      and recurrence_frequency is null
      and service_date is not null
      and subscription_start_date is null
      and weekdays is null
    )
    or (
      schedule_type = 'recurring'
      and recurrence_frequency is not null
      and recurrence_frequency in ('weekly', 'monthly')
      and service_date is null
      and subscription_start_date is not null
      and (
        (
          recurrence_frequency = 'weekly'
          and weekdays is not null
          and cardinality(weekdays) between 1 and 7
          and weekdays <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]
        )
        or (recurrence_frequency = 'monthly' and weekdays is null)
      )
    )
  );

create index customer_bookings_frequency_start_idx
  on public.customer_bookings (recurrence_frequency, subscription_start_date)
  where schedule_type = 'recurring' and status = 'confirmed';

create function public.monthly_recurrence_date(
  p_start_date date,
  p_month_offset integer
)
returns date
language sql
immutable
strict
set search_path = ''
as $$
  with target_month as (
    select (
      date_trunc('month', p_start_date::timestamp)::date
      + p_month_offset * interval '1 month'
    )::date as first_day
  )
  select target_month.first_day
    + least(
        extract(day from p_start_date)::integer,
        extract(
          day from target_month.first_day + interval '1 month - 1 day'
        )::integer
      )
    - 1
  from target_month;
$$;

revoke all on function public.monthly_recurrence_date(date, integer)
  from public, anon, authenticated;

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
      or (
        (p_service_date + p_start_time) at time zone 'Asia/Kolkata'
      ) <= local_now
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
          select count(distinct weekday)::integer
          from unnest(p_weekdays) as weekday
        )
      then
        raise exception 'Choose a valid weekly schedule';
      end if;

      if p_weekdays <> array[1, 2, 3, 4, 5]::smallint[]
        and p_weekdays <> array[6, 7]::smallint[]
        and not (
          p_exclude_booking_id is not null
          and exists (
            select 1
            from public.customer_bookings as existing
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

  select address.postal_code
  into requested_postal_code
  from public.customer_addresses as address
  where address.id = p_address_id
    and address.user_id = current_user_id;

  if requested_postal_code is null then
    raise exception 'Customer address not found';
  end if;
  if not public.is_booking_service_area_ready(requested_postal_code) then
    raise exception 'This PIN code is not enabled for bookings yet';
  end if;

  if p_exclude_booking_id is not null and not exists (
    select 1
    from public.customer_bookings as booking
    where booking.id = p_exclude_booking_id
      and booking.customer_id = current_user_id
      and booking.status = 'confirmed'
  ) then
    raise exception 'Booking not found or no longer active';
  end if;

  return query
  select
    cook.id,
    cook.display_name,
    cook.supported_cuisines,
    cook.service_postal_codes,
    cook.available_weekdays,
    cook.available_from,
    cook.available_to
  from public.cook_profiles as cook
  where cook.is_active
    and (p_cuisine is null or cook.supported_cuisines @> array[p_cuisine])
    and cook.service_postal_codes @> array[requested_postal_code]
    and cook.available_weekdays @> requested_weekdays
    and cook.available_from <= p_start_time
    and cook.available_to >= p_end_time
    and not exists (
      select 1
      from public.customer_bookings as booking
      where booking.cook_id = cook.id
        and booking.status = 'confirmed'
        and booking.id is distinct from p_exclude_booking_id
        and booking.start_time < p_end_time
        and booking.end_time > p_start_time
        and (
          (
            p_schedule_type = 'one_time'
            and booking.schedule_type = 'one_time'
            and booking.service_date = p_service_date
          )
          or (
            p_schedule_type = 'one_time'
            and booking.schedule_type = 'recurring'
            and booking.recurrence_frequency = 'weekly'
            and booking.subscription_start_date <= p_service_date
            and extract(isodow from p_service_date)::smallint = any(booking.weekdays)
          )
          or (
            p_schedule_type = 'one_time'
            and booking.schedule_type = 'recurring'
            and booking.recurrence_frequency = 'monthly'
            and p_service_date >= booking.subscription_start_date
            and public.monthly_recurrence_date(
              booking.subscription_start_date,
              (
                (extract(year from p_service_date)::integer
                  - extract(year from booking.subscription_start_date)::integer) * 12
                + extract(month from p_service_date)::integer
                - extract(month from booking.subscription_start_date)::integer
              )
            ) = p_service_date
          )
          or (
            booking.schedule_type = 'one_time'
            and p_schedule_type = 'recurring'
            and requested_frequency = 'weekly'
            and booking.service_date >= p_subscription_start_date
            and extract(isodow from booking.service_date)::smallint = any(p_weekdays)
          )
          or (
            booking.schedule_type = 'one_time'
            and p_schedule_type = 'recurring'
            and requested_frequency = 'monthly'
            and booking.service_date >= p_subscription_start_date
            and public.monthly_recurrence_date(
              p_subscription_start_date,
              (
                (extract(year from booking.service_date)::integer
                  - extract(year from p_subscription_start_date)::integer) * 12
                + extract(month from booking.service_date)::integer
                - extract(month from p_subscription_start_date)::integer
              )
            ) = booking.service_date
          )
          or (
            p_schedule_type = 'recurring'
            and booking.schedule_type = 'recurring'
            and requested_frequency = 'weekly'
            and booking.recurrence_frequency = 'weekly'
            and booking.weekdays && p_weekdays
          )
          or (
            p_schedule_type = 'recurring'
            and booking.schedule_type = 'recurring'
            and requested_frequency = 'monthly'
            and booking.recurrence_frequency = 'monthly'
            and (
              extract(day from p_subscription_start_date)::integer
                = extract(day from booking.subscription_start_date)::integer
              or least(
                extract(day from p_subscription_start_date)::integer,
                extract(day from booking.subscription_start_date)::integer
              ) >= 28
            )
          )
          or (
            p_schedule_type = 'recurring'
            and booking.schedule_type = 'recurring'
            and requested_frequency <> booking.recurrence_frequency
          )
        )
    )
  order by cook.display_name, cook.id;
end;
$$;

revoke all on function public.find_available_cooks_internal(
  uuid, text, text, date, date, smallint[], time, time, uuid
) from public, anon, authenticated;

create or replace function public.customer_booking_change_window_open(
  p_schedule_type text,
  p_service_date date,
  p_subscription_start_date date,
  p_weekdays smallint[],
  p_start_time time
)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  checked_at timestamptz := clock_timestamp();
  local_today date := (checked_at at time zone 'Asia/Kolkata')::date;
  first_search_date date;
  recurring_end_time time;
  next_visit_start timestamptz;
  first_month_offset integer;
begin
  if p_schedule_type = 'one_time' and p_service_date is not null then
    next_visit_start :=
      (p_service_date + p_start_time) at time zone 'Asia/Kolkata';
  elsif p_schedule_type = 'recurring'
    and p_subscription_start_date is not null
  then
    first_search_date := greatest(local_today, p_subscription_start_date);
    if p_weekdays is null then
      select max(booking.end_time)
      into recurring_end_time
      from public.customer_bookings as booking
      where booking.customer_id = auth.uid()
        and booking.status = 'confirmed'
        and booking.schedule_type = 'recurring'
        and booking.recurrence_frequency = 'monthly'
        and booking.subscription_start_date = p_subscription_start_date
        and booking.start_time = p_start_time;

      first_month_offset := greatest(
        0,
        (
          (extract(year from first_search_date)::integer
            - extract(year from p_subscription_start_date)::integer) * 12
          + extract(month from first_search_date)::integer
          - extract(month from p_subscription_start_date)::integer
        )
      );

      select min(
        (
          monthly_date.visit_date + p_start_time
        ) at time zone 'Asia/Kolkata'
      )
      into next_visit_start
      from generate_series(first_month_offset, first_month_offset + 1)
        as offsets(month_offset)
      cross join lateral (
        select public.monthly_recurrence_date(
          p_subscription_start_date,
          offsets.month_offset
        ) as visit_date
      ) as monthly_date
      where monthly_date.visit_date >= first_search_date
        and (
          (
            (monthly_date.visit_date + p_start_time)
              at time zone 'Asia/Kolkata'
          ) >= checked_at
          or (
            monthly_date.visit_date = local_today
            and recurring_end_time is not null
            and recurring_end_time >
              (checked_at at time zone 'Asia/Kolkata')::time
          )
        );
    elsif cardinality(p_weekdays) > 0 then
      select max(booking.end_time)
      into recurring_end_time
      from public.customer_bookings as booking
      where booking.customer_id = auth.uid()
        and booking.status = 'confirmed'
        and booking.schedule_type = 'recurring'
        and booking.recurrence_frequency = 'weekly'
        and booking.subscription_start_date = p_subscription_start_date
        and booking.weekdays = p_weekdays
        and booking.start_time = p_start_time;

      select min(
        ((first_search_date + offsets.day_offset + p_start_time)
          at time zone 'Asia/Kolkata')
      )
      into next_visit_start
      from generate_series(0, 7) as offsets(day_offset)
      where extract(
          isodow from first_search_date + offsets.day_offset
        )::smallint = any(p_weekdays)
        and (
          (
            (
              first_search_date + offsets.day_offset + p_start_time
            ) at time zone 'Asia/Kolkata'
          ) >= checked_at
          or (
            first_search_date = local_today
            and offsets.day_offset = 0
            and recurring_end_time is not null
            and (local_today + recurring_end_time) at time zone 'Asia/Kolkata'
              > checked_at
          )
        );
    end if;
  end if;

  return next_visit_start is not null
    and next_visit_start >= checked_at + interval '2 hours';
end;
$$;

create or replace function public.update_cook_availability(
  p_service_postal_codes text[],
  p_available_weekdays smallint[],
  p_available_from time,
  p_available_to time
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
    or p_available_from is null
    or p_available_to is null
    or p_available_from >= p_available_to
  then
    raise exception 'Choose valid availability days and hours';
  end if;

  if exists (
    select 1
    from public.customer_bookings as booking
    where booking.cook_id = cook_id
      and booking.status = 'confirmed'
      and booking.schedule_type = 'recurring'
      and (
        (
          booking.recurrence_frequency = 'weekly'
          and not (booking.weekdays <@ p_available_weekdays)
        )
        or (
          booking.recurrence_frequency = 'monthly'
          and not (
            array[1, 2, 3, 4, 5, 6, 7]::smallint[]
              <@ p_available_weekdays
          )
        )
        or p_available_from > booking.start_time
        or p_available_to < booking.end_time
      )
  ) then
    raise exception 'Availability conflicts with a confirmed booking';
  end if;

  update public.cook_applications
  set
    service_postal_codes = p_service_postal_codes,
    available_weekdays = p_available_weekdays,
    available_from = p_available_from,
    available_to = p_available_to
  where user_id = cook_id
    and status = 'approved';

  if not found then
    raise exception 'Approved cook profile not found';
  end if;

  update public.cook_profiles
  set
    service_postal_codes = p_service_postal_codes,
    available_weekdays = p_available_weekdays,
    available_from = p_available_from,
    available_to = p_available_to
  where id = cook_id
    and is_active;
end;
$$;

revoke all on function public.update_cook_availability(
  text[], smallint[], time, time
) from public, anon;
grant execute on function public.update_cook_availability(
  text[], smallint[], time, time
) to authenticated;

commit;
