begin;

alter table public.booking_visits
  add column arrived_at timestamptz;

create function public.mark_cook_booking_visit_arrived(
  p_booking_id uuid,
  p_service_date date
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  visit_id uuid;
  booking_end_time time;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select booking.end_time into booking_end_time
  from public.customer_bookings as booking
  join public.cook_profiles as cook on cook.id = booking.cook_id
  where booking.id = p_booking_id
    and booking.cook_id = auth.uid()
    and booking.status = 'confirmed'
    and cook.is_active
  for update of booking;

  if not found then
    raise exception 'Booking not found or unavailable';
  end if;
  if p_service_date is distinct from
    (statement_timestamp() at time zone 'Asia/Kolkata')::date then
    return 'visit_not_today';
  end if;
  if not public.booking_visit_matches_schedule(p_booking_id, p_service_date) then
    return 'visit_not_scheduled';
  end if;
  if ((p_service_date + booking_end_time) at time zone 'Asia/Kolkata')
    <= statement_timestamp() then
    return 'visit_window_passed';
  end if;

  insert into public.booking_visits as visit (booking_id, service_date, arrived_at)
  values (p_booking_id, p_service_date, clock_timestamp())
  on conflict (booking_id, service_date) do update
    set arrived_at = coalesce(visit.arrived_at, excluded.arrived_at)
    where visit.completed_at is null
  returning id into visit_id;

  if visit_id is null then
    return 'visit_completed';
  end if;
  return 'arrived';
end;
$$;

revoke all on function public.mark_cook_booking_visit_arrived(uuid, date)
  from public, anon, authenticated;
grant execute on function public.mark_cook_booking_visit_arrived(uuid, date)
  to authenticated;

create or replace function public.ensure_customer_booking_visit(
  p_booking_id uuid,
  p_service_date date
)
returns table (
  visit_id uuid,
  service_date date,
  started_at timestamptz,
  completed_at timestamptz,
  start_otp text,
  end_otp text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  booking_record public.customer_bookings%rowtype;
  visit_record public.booking_visits%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select booking.*
  into booking_record
  from public.customer_bookings as booking
  where booking.id = p_booking_id
    and booking.customer_id = auth.uid()
    and booking.status = 'confirmed';

  if not found then
    raise exception 'Booking not found or unavailable';
  end if;

  if p_service_date < (statement_timestamp() at time zone 'Asia/Kolkata')::date
    or p_service_date > (
      (statement_timestamp() at time zone 'Asia/Kolkata')::date + 62
    )
    or not public.booking_visit_matches_schedule(p_booking_id, p_service_date)
  then
    raise exception 'Choose a scheduled visit date in the next 62 days';
  end if;

  select visit.*
  into visit_record
  from public.booking_visits as visit
  where visit.booking_id = p_booking_id
    and visit.service_date = p_service_date
  for update;

  if not found then
    if (
      (p_service_date + booking_record.end_time) at time zone 'Asia/Kolkata'
    ) <= statement_timestamp() then
      raise exception 'Codes can only be prepared before the visit ends';
    end if;

    insert into public.booking_visits (booking_id, service_date)
    values (p_booking_id, p_service_date)
    on conflict on constraint booking_visits_booking_id_service_date_key do nothing
    returning * into visit_record;

    if not found then
      select visit.*
      into strict visit_record
      from public.booking_visits as visit
      where visit.booking_id = p_booking_id
        and visit.service_date = p_service_date
      for update;
    end if;
  end if;

  if visit_record.completed_at is null
    and visit_record.started_at is null
    and ((p_service_date + booking_record.end_time) at time zone 'Asia/Kolkata')
      <= statement_timestamp()
    and not exists (
      select 1 from public.booking_visit_codes as codes
      where codes.visit_id = visit_record.id
    )
  then
    raise exception 'Codes can only be prepared before the visit ends';
  end if;

  if visit_record.completed_at is null then
    insert into public.booking_visit_codes (visit_id, start_otp, end_otp)
    values (
      visit_record.id,
      public.generate_booking_visit_otp(),
      public.generate_booking_visit_otp()
    )
    on conflict on constraint booking_visit_codes_pkey do nothing;

    if visit_record.started_at is not null then
      update public.booking_visit_codes as codes
      set start_otp = null
      where codes.visit_id = visit_record.id;
    end if;

    if (
      visit_record.started_at is null
      and visit_record.start_code_attempts >= 5
    ) or (
      visit_record.started_at is not null
      and visit_record.end_code_attempts >= 5
    ) then
      update public.booking_visit_codes as codes
      set start_otp = case
            when visit_record.started_at is null
              then public.generate_booking_visit_otp()
            else null
          end,
          end_otp = public.generate_booking_visit_otp()
      where codes.visit_id = visit_record.id;

      update public.booking_visits as visit
      set start_code_attempts = case
            when visit_record.started_at is null then 0
            else visit.start_code_attempts
          end,
          end_code_attempts = 0
      where visit.id = visit_record.id;
    end if;

    select visit.*
    into visit_record
    from public.booking_visits as visit
    where visit.id = visit_record.id;
  end if;

  return query
  select
    visit_record.id,
    visit_record.service_date,
    visit_record.started_at,
    visit_record.completed_at,
    case
      when visit_record.started_at is null then codes.start_otp
      else null
    end,
    case
      when visit_record.completed_at is null then codes.end_otp
      else null
    end
  from public.booking_visit_codes as codes
  where codes.visit_id = visit_record.id;

  if not found and visit_record.completed_at is not null then
    return query
    select
      visit_record.id,
      visit_record.service_date,
      visit_record.started_at,
      visit_record.completed_at,
      null::text,
      null::text;
  end if;
end;
$$;

commit;
