begin;

create table public.booking_visits (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.customer_bookings (id) on delete cascade,
  service_date date not null,
  started_at timestamptz,
  completed_at timestamptz,
  start_code_attempts smallint not null default 0
    check (start_code_attempts between 0 and 5),
  end_code_attempts smallint not null default 0
    check (end_code_attempts between 0 and 5),
  created_at timestamptz not null default now(),
  unique (booking_id, service_date),
  check (completed_at is null or started_at is not null)
);

create table public.booking_visit_codes (
  visit_id uuid primary key references public.booking_visits (id) on delete cascade,
  start_otp text check (start_otp is null or start_otp ~ '^[0-9]{6}$'),
  end_otp text check (end_otp is null or end_otp ~ '^[0-9]{6}$'),
  created_at timestamptz not null default now()
);

create index booking_visits_booking_date_idx
  on public.booking_visits (booking_id, service_date desc);
create index booking_visits_completed_at_idx
  on public.booking_visits (completed_at desc)
  where completed_at is not null;

alter table public.booking_visits enable row level security;
alter table public.booking_visit_codes enable row level security;

grant select on public.booking_visits to authenticated, service_role;
grant all on public.booking_visits to service_role;
grant all on public.booking_visit_codes to service_role;
revoke all on public.booking_visit_codes from public, anon, authenticated;

create policy "Customers can view their booking visits"
  on public.booking_visits for select
  to authenticated
  using (
    exists (
      select 1
      from public.customer_bookings as booking
      where booking.id = booking_visits.booking_id
        and booking.customer_id = (select auth.uid())
    )
  );

create policy "Assigned cooks can view booking visits"
  on public.booking_visits for select
  to authenticated
  using (
    exists (
      select 1
      from public.customer_bookings as booking
      where booking.id = booking_visits.booking_id
        and booking.cook_id = (select auth.uid())
    )
  );

create function public.cook_has_completed_booking_visit(p_booking_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.customer_bookings as booking
    join public.booking_visits as visit
      on visit.booking_id = booking.id
    where booking.id = p_booking_id
      and booking.cook_id = auth.uid()
      and visit.completed_at is not null
  );
$$;

revoke all on function public.cook_has_completed_booking_visit(uuid)
  from public, anon, authenticated;
grant execute on function public.cook_has_completed_booking_visit(uuid)
  to authenticated;

create policy "Cooks can view bookings with completed visits"
  on public.customer_bookings for select
  to authenticated
  using (
    cook_id = (select auth.uid())
    and status = 'cancelled'
    and public.cook_has_completed_booking_visit(id)
  );

create function public.generate_booking_visit_otp()
returns text
language sql
volatile
set search_path = ''
as $$
  with nonce as (
    select decode(
      substr(replace(gen_random_uuid()::text, '-', ''), 1, 8),
      'hex'
    ) as bytes
  )
  select lpad(
    (
      100000
      + (
        (
          get_byte(nonce.bytes, 0)::bigint * 16777216
          + get_byte(nonce.bytes, 1)::bigint * 65536
          + get_byte(nonce.bytes, 2)::bigint * 256
          + get_byte(nonce.bytes, 3)::bigint
        ) % 900000
      )
    )::text,
    6,
    '0'
  )
  from nonce;
$$;

revoke all on function public.generate_booking_visit_otp()
  from public, anon, authenticated;

create function public.booking_visit_matches_schedule(
  p_booking_id uuid,
  p_service_date date
)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.customer_bookings as booking
    where booking.id = p_booking_id
      and booking.status = 'confirmed'
      and (
        (
          booking.schedule_type = 'one_time'
          and booking.service_date = p_service_date
        )
        or (
          booking.schedule_type = 'recurring'
          and booking.recurrence_frequency = 'weekly'
          and booking.subscription_start_date <= p_service_date
          and extract(isodow from p_service_date)::smallint = any(booking.weekdays)
        )
        or (
          booking.schedule_type = 'recurring'
          and booking.recurrence_frequency = 'monthly'
          and booking.subscription_start_date <= p_service_date
          and p_service_date = public.monthly_recurrence_date(
            booking.subscription_start_date,
            (
              (
                extract(year from p_service_date)::integer
                - extract(year from booking.subscription_start_date)::integer
              ) * 12
              + extract(month from p_service_date)::integer
              - extract(month from booking.subscription_start_date)::integer
            )
          )
        )
      )
  );
$$;

revoke all on function public.booking_visit_matches_schedule(uuid, date)
  from public, anon, authenticated;

create function public.remove_unscheduled_booking_visits()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.booking_visits as visit
  where visit.booking_id = new.id
    and visit.started_at is null
    and visit.completed_at is null
    and not public.booking_visit_matches_schedule(new.id, visit.service_date);

  return new;
end;
$$;

revoke all on function public.remove_unscheduled_booking_visits()
  from public, anon, authenticated;

create trigger customer_bookings_remove_unscheduled_visits
after update of
  status,
  schedule_type,
  service_date,
  subscription_start_date,
  weekdays,
  recurrence_frequency
on public.customer_bookings
for each row
execute function public.remove_unscheduled_booking_visits();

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
    returning * into visit_record;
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

revoke all on function public.ensure_customer_booking_visit(uuid, date)
  from public, anon, authenticated;
grant execute on function public.ensure_customer_booking_visit(uuid, date)
  to authenticated;

create or replace function public.verify_cook_booking_visit_otp(
  p_booking_id uuid,
  p_service_date date,
  p_phase text,
  p_otp text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  booking_record public.customer_bookings%rowtype;
  visit_record public.booking_visits%rowtype;
  expected_otp text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if p_phase not in ('start', 'end') then
    raise exception 'Choose a valid verification step';
  end if;

  select booking.*
  into booking_record
  from public.customer_bookings as booking
  where booking.id = p_booking_id
    and booking.cook_id = auth.uid()
    and booking.status = 'confirmed';

  if not found then
    raise exception 'Booking not found or unavailable';
  end if;

  if not public.booking_visit_matches_schedule(p_booking_id, p_service_date) then
    return 'visit_not_scheduled';
  end if;

  select visit.*
  into visit_record
  from public.booking_visits as visit
  where visit.booking_id = p_booking_id
    and visit.service_date = p_service_date
  for update;

  if not found then
    return 'visit_not_prepared';
  end if;

  if p_phase = 'start' then
    if visit_record.started_at is not null then
      return 'already_started';
    end if;
    if visit_record.completed_at is not null then
      return 'already_completed';
    end if;
    if (
      (p_service_date + booking_record.start_time) at time zone 'Asia/Kolkata'
    ) > statement_timestamp() then
      return 'visit_not_started';
    end if;
    if (
      (p_service_date + booking_record.end_time) at time zone 'Asia/Kolkata'
    ) <= statement_timestamp() then
      return 'visit_window_passed';
    end if;
    if visit_record.start_code_attempts >= 5 then
      return 'too_many_attempts';
    end if;

    select codes.start_otp
    into expected_otp
    from public.booking_visit_codes as codes
    where codes.visit_id = visit_record.id;

    if p_otp is null
      or p_otp !~ '^[0-9]{6}$'
      or p_otp is distinct from expected_otp
    then
      update public.booking_visits as visit
      set start_code_attempts = visit.start_code_attempts + 1
      where visit.id = visit_record.id;
      return 'incorrect_code';
    end if;

    update public.booking_visits as visit
    set started_at = clock_timestamp()
    where visit.id = visit_record.id;

    update public.booking_visit_codes as codes
    set start_otp = null
    where codes.visit_id = visit_record.id;

    return 'start_verified';
  end if;

  if visit_record.completed_at is not null then
    return 'already_completed';
  end if;
  if visit_record.started_at is null then
    return 'start_required';
  end if;
  if visit_record.end_code_attempts >= 5 then
    return 'too_many_attempts';
  end if;

  select codes.end_otp
  into expected_otp
  from public.booking_visit_codes as codes
  where codes.visit_id = visit_record.id;

  if p_otp is null
    or p_otp !~ '^[0-9]{6}$'
    or p_otp is distinct from expected_otp
  then
    update public.booking_visits as visit
    set end_code_attempts = visit.end_code_attempts + 1
    where visit.id = visit_record.id;
    return 'incorrect_code';
  end if;

  update public.booking_visits as visit
  set completed_at = clock_timestamp()
  where visit.id = visit_record.id;

  delete from public.booking_visit_codes as codes
  where codes.visit_id = visit_record.id;

  return 'visit_completed';
end;
$$;

revoke all on function public.verify_cook_booking_visit_otp(uuid, date, text, text)
  from public, anon, authenticated;
grant execute on function public.verify_cook_booking_visit_otp(uuid, date, text, text)
  to authenticated;

commit;
