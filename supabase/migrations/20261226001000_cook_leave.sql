begin;

create table public.cook_leave_requests (
  id uuid primary key default gen_random_uuid(),
  cook_id uuid not null references public.cook_profiles(id) on delete restrict,
  leave_date date not null,
  start_time time not null,
  end_time time not null,
  full_day boolean not null,
  reason text not null check (char_length(btrim(reason)) between 1 and 500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete restrict,
  review_note text check (char_length(review_note) <= 500),
  check (start_time < end_time),
  check (not full_day or (start_time = '00:00' and end_time = '24:00')),
  check ((status = 'pending' and reviewed_at is null and reviewed_by is null)
    or (status <> 'pending' and reviewed_at is not null and reviewed_by is not null))
);
create index cook_leave_approved_lookup on public.cook_leave_requests (cook_id, leave_date)
  where status = 'approved';

create table public.cook_leave_audit (
  id bigint generated always as identity primary key,
  leave_id uuid not null references public.cook_leave_requests(id) on delete restrict,
  actor_id uuid not null references auth.users(id) on delete restrict,
  action text not null check (action in ('submitted', 'approved', 'rejected')),
  note text check (char_length(note) <= 500),
  created_at timestamptz not null default now()
);

alter table public.cook_leave_requests enable row level security;
alter table public.cook_leave_audit enable row level security;
revoke all on public.cook_leave_requests, public.cook_leave_audit from public, anon, authenticated;
grant select on public.cook_leave_requests to authenticated;
grant select on public.cook_leave_requests, public.cook_leave_audit to service_role;
create policy "Cooks can view their leave"
  on public.cook_leave_requests for select to authenticated
  using (cook_id = (select auth.uid()));

create function public.submit_cook_leave(
  p_date date, p_start time, p_end time, p_full_day boolean, p_reason text
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  cook uuid := auth.uid();
  request_id uuid;
begin
  if cook is null or p_date is null or p_full_day is null
    or p_date < (now() at time zone 'Asia/Kolkata')::date
    or p_reason is null or char_length(btrim(p_reason)) not between 1 and 500
    or (not p_full_day and (p_start is null or p_end is null or p_start >= p_end))
  then raise exception 'Invalid leave request'; end if;
  perform 1 from public.cook_profiles where id = cook and is_active for update;
  if not found then raise exception 'Active cook profile required'; end if;
  insert into public.cook_leave_requests (cook_id, leave_date, start_time, end_time, full_day, reason)
  values (cook, p_date, case when p_full_day then '00:00'::time else p_start end,
    case when p_full_day then '24:00'::time else p_end end, p_full_day, btrim(p_reason))
  returning id into request_id;
  insert into public.cook_leave_audit (leave_id, actor_id, action)
    values (request_id, cook, 'submitted');
  return request_id;
end;
$$;
revoke all on function public.submit_cook_leave(date, time, time, boolean, text) from public, anon;
grant execute on function public.submit_cook_leave(date, time, time, boolean, text) to authenticated;

create function public.review_cook_leave(
  p_leave_id uuid, p_reviewer_id uuid, p_decision text, p_note text
)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  request public.cook_leave_requests%rowtype;
begin
  if p_reviewer_id is null or p_decision is null or p_decision not in ('approved', 'rejected')
    or char_length(coalesce(p_note, '')) > 500 then
    raise exception 'Invalid leave decision';
  end if;
  select * into request from public.cook_leave_requests where id = p_leave_id;
  if not found then raise exception 'Leave request not found'; end if;
  perform 1 from public.cook_profiles where id = request.cook_id for update;
  select * into request from public.cook_leave_requests where id = p_leave_id for update;
  if request.status <> 'pending' or request.cook_id = p_reviewer_id then
    raise exception 'Leave request cannot be reviewed';
  end if;
  update public.cook_leave_requests
    set status = p_decision, reviewed_at = now(), reviewed_by = p_reviewer_id,
      review_note = nullif(btrim(p_note), '')
    where id = p_leave_id;
  insert into public.cook_leave_audit (leave_id, actor_id, action, note)
    values (p_leave_id, p_reviewer_id, p_decision, nullif(btrim(p_note), ''));
end;
$$;
revoke all on function public.review_cook_leave(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.review_cook_leave(uuid, uuid, text, text) to service_role;

create function public.leave_matches_schedule(
  p_leave_date date, p_schedule_type text, p_service_date date,
  p_start_date date, p_weekdays smallint[]
)
returns boolean language sql immutable set search_path = ''
as $$
  select case
    when p_schedule_type = 'one_time' then p_leave_date = p_service_date
    when p_schedule_type = 'recurring' and p_leave_date >= p_start_date and p_weekdays is not null
      then extract(isodow from p_leave_date)::smallint = any(p_weekdays)
    when p_schedule_type = 'recurring' and p_leave_date >= p_start_date and p_weekdays is null
      then public.monthly_recurrence_date(p_start_date,
        (extract(year from p_leave_date)::integer - extract(year from p_start_date)::integer) * 12
        + extract(month from p_leave_date)::integer - extract(month from p_start_date)::integer) = p_leave_date
    else false
  end;
$$;
revoke all on function public.leave_matches_schedule(date, text, date, date, smallint[]) from public, anon, authenticated;

alter function public.find_available_cooks_internal(
  uuid, text, text, date, date, smallint[], time, time, uuid
) rename to find_available_cooks_before_leave;
revoke all on function public.find_available_cooks_before_leave(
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
language sql security definer set search_path = ''
as $$
  select available.*
  from public.find_available_cooks_before_leave(
    p_address_id, p_cuisine, p_schedule_type, p_service_date,
    p_subscription_start_date, p_weekdays, p_start_time, p_end_time, p_exclude_booking_id
  ) as available
  where not exists (
    select 1 from public.cook_leave_requests as leave
    where leave.cook_id = available.id and leave.status = 'approved'
      and leave.start_time < p_end_time and leave.end_time > p_start_time
      and public.leave_matches_schedule(leave.leave_date, p_schedule_type, p_service_date,
        p_subscription_start_date, p_weekdays)
  );
$$;
revoke all on function public.find_available_cooks_internal(
  uuid, text, text, date, date, smallint[], time, time, uuid
) from public, anon, authenticated;

create function public.admin_leave_conflicts()
returns table (leave_id uuid, booking_id uuid)
language sql security definer set search_path = ''
as $$
  select leave.id, booking.id
  from public.cook_leave_requests as leave
  join public.customer_bookings as booking on booking.cook_id = leave.cook_id
    and booking.status = 'confirmed'
    and booking.start_time < leave.end_time and booking.end_time > leave.start_time
    and public.leave_matches_schedule(leave.leave_date, booking.schedule_type, booking.service_date,
      booking.subscription_start_date, booking.weekdays)
  where leave.status = 'approved'
    and leave.leave_date >= (now() at time zone 'Asia/Kolkata')::date;
$$;
revoke all on function public.admin_leave_conflicts() from public, anon, authenticated;
grant execute on function public.admin_leave_conflicts() to service_role;

commit;
