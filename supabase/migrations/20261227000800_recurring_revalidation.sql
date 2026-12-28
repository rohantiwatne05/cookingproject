begin;

create extension if not exists pg_cron with schema pg_catalog;

create table public.recurring_revalidation_revision (
  id boolean primary key default true check (id),
  revision bigint not null default 0
);
insert into public.recurring_revalidation_revision (id) values (true);

create table public.recurring_occurrence_revalidations (
  booking_id uuid not null references public.customer_bookings(id) on delete cascade,
  service_date date not null,
  cook_id uuid not null references public.cook_profiles(id) on delete restrict,
  checked_at timestamptz not null,
  route_revision bigint not null,
  checked_within_48_hours boolean not null,
  status text not null check (status in ('eligible', 'exception')),
  reason text,
  primary key (booking_id, service_date)
);

create table public.recurring_occurrence_exceptions (
  booking_id uuid not null references public.customer_bookings(id) on delete restrict,
  service_date date not null,
  cook_id uuid not null references public.cook_profiles(id) on delete restrict,
  reason text not null,
  status text not null check (status in ('open', 'resolved')),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  primary key (booking_id, service_date)
);

create table public.recurring_occurrence_exception_audit (
  id bigint generated always as identity primary key,
  booking_id uuid not null,
  service_date date not null,
  cook_id uuid not null references public.cook_profiles(id) on delete restrict,
  action text not null check (action in ('opened', 'reopened', 'resolved')),
  reason text not null,
  created_at timestamptz not null default clock_timestamp(),
  foreign key (booking_id, service_date) references public.recurring_occurrence_exceptions(booking_id, service_date)
);

alter table public.recurring_revalidation_revision enable row level security;
alter table public.recurring_occurrence_revalidations enable row level security;
alter table public.recurring_occurrence_exceptions enable row level security;
alter table public.recurring_occurrence_exception_audit enable row level security;
revoke all on public.recurring_revalidation_revision, public.recurring_occurrence_revalidations,
  public.recurring_occurrence_exceptions, public.recurring_occurrence_exception_audit
  from public, anon, authenticated, service_role;
grant select on public.recurring_occurrence_revalidations, public.recurring_occurrence_exceptions,
  public.recurring_occurrence_exception_audit to service_role;

create function public.invalidate_recurring_routes()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  update public.recurring_revalidation_revision set revision = revision + 1 where id;
  return null;
end;
$$;
revoke all on function public.invalidate_recurring_routes() from public, anon, authenticated;
create trigger invalidate_recurring_routes
after insert or update or delete on public.locality_travel_times
for each statement execute function public.invalidate_recurring_routes();
create trigger invalidate_recurring_buffer
after update on public.platform_settings
for each row when (new.key = 'rise_visit_buffer_minutes' and new.numeric_value is distinct from old.numeric_value)
execute function public.invalidate_recurring_routes();

create function public.invalidate_reassigned_occurrence()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.recurring_occurrence_revalidations
  where booking_id = new.booking_id and service_date = new.service_date;
  return null;
end;
$$;
revoke all on function public.invalidate_reassigned_occurrence() from public, anon, authenticated;
create trigger invalidate_reassigned_occurrence
after insert or update on public.booking_occurrence_assignments
for each row execute function public.invalidate_reassigned_occurrence();

create function public.run_recurring_revalidation()
returns integer language plpgsql security definer set search_path = ''
as $$
declare
  occurrence record;
  booking public.customer_bookings%rowtype;
  assigned_cook uuid;
  current_revision bigint;
  previous_subject text := current_setting('request.jwt.claim.sub', true);
  eligible boolean;
  due_48 boolean;
  failure_reason text;
  previous_status text;
  processed integer := 0;
begin
  if not pg_try_advisory_xact_lock(20261227, 8) then return 0; end if;
  select revision into strict current_revision from public.recurring_revalidation_revision where id;
  for occurrence in
    select e.booking_id, e.service_date from public.recurring_occurrence_exceptions as e
    where e.status = 'open' order by e.booking_id, e.service_date
  loop
    select * into booking from public.customer_bookings where id = occurrence.booking_id for update;
    if booking.status <> 'confirmed' or booking.schedule_type <> 'recurring'
      or not public.booking_visit_matches_schedule(booking.id, occurrence.service_date) then
      update public.recurring_occurrence_exceptions
      set status = 'resolved', updated_at = clock_timestamp()
      where booking_id = booking.id and service_date = occurrence.service_date and status = 'open';
      if found then
        insert into public.recurring_occurrence_exception_audit (booking_id, service_date, cook_id, action, reason)
        select booking_id, service_date, cook_id, 'resolved', 'Booking no longer includes this occurrence'
        from public.recurring_occurrence_exceptions
        where booking_id = booking.id and service_date = occurrence.service_date;
      end if;
    end if;
  end loop;
  for occurrence in
    select b.id, d.day::date as service_date
    from public.customer_bookings as b
    cross join lateral generate_series(
      (statement_timestamp() at time zone 'Asia/Kolkata')::date,
      (statement_timestamp() at time zone 'Asia/Kolkata')::date + 28,
      interval '1 day'
    ) as d(day)
    left join public.recurring_occurrence_revalidations as prior
      on prior.booking_id = b.id and prior.service_date = d.day::date
    where b.status = 'confirmed' and b.schedule_type = 'recurring'
      and ((d.day::date + b.start_time) at time zone 'Asia/Kolkata') > statement_timestamp()
      and ((d.day::date + b.start_time) at time zone 'Asia/Kolkata') <= statement_timestamp() + interval '28 days'
      and public.booking_visit_matches_schedule(b.id, d.day::date)
      and (prior.booking_id is null or prior.route_revision <> current_revision
        or (prior.checked_at at time zone 'Asia/Kolkata')::date < (statement_timestamp() at time zone 'Asia/Kolkata')::date
        or (not prior.checked_within_48_hours and
          ((d.day::date + b.start_time) at time zone 'Asia/Kolkata') <= statement_timestamp() + interval '48 hours'))
    order by b.id, d.day
  loop
    select * into booking from public.customer_bookings where id = occurrence.id for update;
    if booking.status <> 'confirmed' or booking.schedule_type <> 'recurring'
      or not public.booking_visit_matches_schedule(booking.id, occurrence.service_date)
      or ((occurrence.service_date + booking.start_time) at time zone 'Asia/Kolkata') <= statement_timestamp()
    then continue; end if;
    assigned_cook := public.occurrence_assigned_cook(booking.id, occurrence.service_date);
    perform 1 from public.cook_profiles where id = assigned_cook for update;
    due_48 := ((occurrence.service_date + booking.start_time) at time zone 'Asia/Kolkata')
      <= statement_timestamp() + interval '48 hours';
    failure_reason := null;
    perform set_config('request.jwt.claim.sub', booking.customer_id::text, true);
    begin
      select exists (
        select 1 from public.find_available_cooks_internal(
          booking.address_id, booking.cuisine, 'one_time', occurrence.service_date,
          null, null, booking.start_time, booking.end_time, booking.id
        ) as candidate where candidate.id = assigned_cook
      ) into eligible;
    exception when others then
      eligible := false;
      failure_reason := 'The eligibility check could not complete. Review booking and travel configuration.';
      raise warning 'Recurring eligibility check failed for booking %, date %: %', booking.id, occurrence.service_date, sqlerrm;
    end;
    perform set_config('request.jwt.claim.sub', coalesce(previous_subject, ''), true);
    if exists (select 1 from jsonb_array_elements(booking.selected_items) as item
        where item->>'dietaryType' = 'non_vegetarian')
      and not exists (select 1 from public.cook_profiles where id = assigned_cook and can_cook_non_veg)
    then eligible := false; end if;
    if not eligible and failure_reason is null then
      if (select count(*) from public.cook_documents as document
          where document.cook_id = assigned_cook and document.is_current
            and document.status = 'approved'
            and (document.expires_on is null or document.expires_on >= occurrence.service_date)) <> 4 then
        failure_reason := 'Required cook documents are missing, unapproved or expired for this date.';
      elsif exists (select 1 from public.cook_leave_requests as leave
          where leave.cook_id = assigned_cook and leave.status = 'approved'
            and leave.leave_date = occurrence.service_date
            and leave.start_time < booking.end_time and leave.end_time > booking.start_time) then
        failure_reason := 'Approved leave overlaps this visit.';
      else
        failure_reason := 'Assigned cook failed the eligibility check: review coverage, schedule and travel.';
      end if;
    end if;
    insert into public.recurring_occurrence_revalidations (
      booking_id, service_date, cook_id, checked_at, route_revision, checked_within_48_hours, status, reason
    ) values (booking.id, occurrence.service_date, assigned_cook, clock_timestamp(), current_revision,
      due_48, case when eligible then 'eligible' else 'exception' end, failure_reason)
    on conflict (booking_id, service_date) do update set
      cook_id = excluded.cook_id, checked_at = excluded.checked_at,
      route_revision = excluded.route_revision, checked_within_48_hours = excluded.checked_within_48_hours,
      status = excluded.status, reason = excluded.reason;

    select status into previous_status from public.recurring_occurrence_exceptions
      where booking_id = booking.id and service_date = occurrence.service_date;
    if not eligible then
      insert into public.recurring_occurrence_exceptions (booking_id, service_date, cook_id, reason, status)
      values (booking.id, occurrence.service_date, assigned_cook, failure_reason, 'open')
      on conflict (booking_id, service_date) do update set
        cook_id = excluded.cook_id, reason = excluded.reason, status = 'open', updated_at = clock_timestamp();
      if previous_status is distinct from 'open' then
        insert into public.recurring_occurrence_exception_audit (booking_id, service_date, cook_id, action, reason)
        values (booking.id, occurrence.service_date, assigned_cook,
          case when previous_status is null then 'opened' else 'reopened' end, failure_reason);
      end if;
    elsif previous_status = 'open' then
      update public.recurring_occurrence_exceptions
      set status = 'resolved', cook_id = assigned_cook, updated_at = clock_timestamp()
      where booking_id = booking.id and service_date = occurrence.service_date;
      insert into public.recurring_occurrence_exception_audit (booking_id, service_date, cook_id, action, reason)
      values (booking.id, occurrence.service_date, assigned_cook, 'resolved', 'Eligibility check passed');
    end if;
    processed := processed + 1;
  end loop;
  return processed;
end;
$$;
revoke all on function public.run_recurring_revalidation() from public, anon, authenticated;
grant execute on function public.run_recurring_revalidation() to service_role;

select cron.schedule('rasoigo-recurring-revalidation', '* * * * *', 'select public.run_recurring_revalidation()');

commit;
