begin;

create function public.guard_legacy_occurrence_assignment()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  parent_id uuid;
begin
  for parent_id in
    select distinct id from unnest(array[
      case when tg_op <> 'INSERT' then old.booking_id end,
      case when tg_op <> 'DELETE' then new.booking_id end
    ]) id where id is not null order by id
  loop
    perform 1 from public.customer_bookings where id = parent_id for update;
    if exists (select 1 from public.booking_occurrences where booking_id = parent_id) then
      raise exception 'Individual visits exist for this booking; use occurrence assignment';
    end if;
  end loop;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function public.guard_legacy_occurrence_assignment()
  from public, anon, authenticated, service_role;
create trigger guard_legacy_occurrence_assignment
before insert or update or delete on public.booking_occurrence_assignments
for each row execute function public.guard_legacy_occurrence_assignment();

alter function public.reassign_booking_occurrence(uuid, date, uuid, uuid, text)
  rename to reassign_legacy_booking_occurrence_internal;
revoke all on function public.reassign_legacy_booking_occurrence_internal(uuid, date, uuid, uuid, text)
  from public, anon, authenticated, service_role;
create function public.reassign_booking_occurrence(
  p_booking_id uuid, p_service_date date, p_cook_id uuid, p_admin_id uuid, p_reason text
)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform 1 from public.customer_bookings where id = p_booking_id for update;
  if exists (select 1 from public.booking_occurrences where booking_id = p_booking_id) then
    raise exception 'Individual visits exist for this booking; use occurrence assignment';
  end if;
  perform public.reassign_legacy_booking_occurrence_internal(
    p_booking_id, p_service_date, p_cook_id, p_admin_id, p_reason
  );
end;
$$;
revoke all on function public.reassign_booking_occurrence(uuid, date, uuid, uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.reassign_booking_occurrence(uuid, date, uuid, uuid, text)
  to service_role;

create or replace function public.find_available_cooks_before_cancelled_occurrences(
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
  select b.* into booking from public.customer_bookings b
    where b.id = p_booking_id and b.status = 'confirmed' for share;
  if not found then raise exception 'Occurrence not found or booking unavailable'; end if;
  select o.* into occurrence from public.booking_occurrences o
    where o.id = p_occurrence_id and o.booking_id = booking.id
      and o.status in ('planned', 'scheduled') for share;
  if not found then raise exception 'Occurrence not found or booking unavailable'; end if;
  select numeric_value into travel_buffer from public.platform_settings
    where key = 'rise_visit_buffer_minutes' for share;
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
      from public.customer_bookings b
      left join public.booking_occurrence_assignments a
        on a.booking_id = b.id and a.service_date = occurrence.service_date
      where b.status = 'confirmed' and b.id <> booking.id
        and public.booking_visit_matches_schedule(b.id, occurrence.service_date)
      union all
      select o.assigned_cook_id, b.address_id, o.start_time, o.end_time
      from public.booking_occurrences o
      join public.customer_bookings b on b.id = o.booking_id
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
      null, null, occurrence.start_time, occurrence.end_time, booking.id, occurrence.id
    ) candidate
    left join lateral (
      select max(busy.end_time) as end_time from busy
      where busy.cook_id = candidate.id and busy.end_time <= occurrence.start_time
    ) previous on true
    left join lateral (
      select min(busy.start_time) as start_time from busy
      where busy.cook_id = candidate.id and busy.start_time >= occurrence.end_time
    ) following on true
    where not exists (
      select 1 from busy where busy.cook_id = candidate.id
        and busy.start_time < occurrence.end_time and busy.end_time > occurrence.start_time
    )
    and not exists (
      select 1 from busy where busy.cook_id = candidate.id and busy.end_time = previous.end_time
        and not public.booking_travel_leg_fits(busy.address_id, booking.address_id,
          occurrence.start_time - busy.end_time, travel_buffer::integer)
    )
    and not exists (
      select 1 from busy where busy.cook_id = candidate.id and busy.start_time = following.start_time
        and not public.booking_travel_leg_fits(booking.address_id, busy.address_id,
          busy.start_time - occurrence.end_time, travel_buffer::integer)
    )
    and (not exists (
      select 1 from jsonb_array_elements(booking.selected_items) item
      where item->>'dietaryType' = 'non_vegetarian'
    ) or exists (
      select 1 from public.cook_profiles cook where cook.id = candidate.id and cook.can_cook_non_veg
    ));
  exception when others then
    perform set_config('request.jwt.claim.sub', coalesce(saved_subject, ''), true);
    raise;
  end;
  perform set_config('request.jwt.claim.sub', coalesce(saved_subject, ''), true);
end;
$$;

create function public.reassign_assigned_booking_occurrence(
  p_booking_id uuid, p_occurrence_id uuid, p_service_date date,
  p_expected_cook_id uuid, p_cook_id uuid, p_admin_id uuid, p_reason text
)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  occurrence public.booking_occurrences%rowtype;
  saved_subject text := current_setting('request.jwt.claim.sub', true);
  saved_reason text := current_setting('rasoigo.occurrence_event_reason', true);
begin
  if p_booking_id is null or p_occurrence_id is null or p_service_date is null
    or p_expected_cook_id is null or p_cook_id is null or p_admin_id is null
    or p_reason is null or char_length(btrim(p_reason)) not between 1 and 500
    or not exists (select 1 from auth.users where id = p_admin_id) then
    raise exception 'Invalid assignment details';
  end if;
  if current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'Occurrence assignment requires read committed isolation';
  end if;
  perform 1 from public.customer_bookings
    where id = p_booking_id and status = 'confirmed' for update;
  if not found then raise exception 'Occurrence not found or booking unavailable'; end if;
  select * into occurrence from public.booking_occurrences
    where id = p_occurrence_id and booking_id = p_booking_id
      and service_date = p_service_date for update;
  if not found then raise exception 'Occurrence not found or booking unavailable'; end if;
  if occurrence.status <> 'scheduled'
    or occurrence.assigned_cook_id is distinct from p_expected_cook_id then
    raise exception 'The occurrence assignment changed; refresh and try again';
  end if;
  if p_cook_id = p_expected_cook_id then raise exception 'Cook is already assigned'; end if;
  if ((occurrence.service_date + occurrence.start_time) at time zone 'Asia/Kolkata')
    <= statement_timestamp() then raise exception 'Choose a future occurrence'; end if;
  if exists (select 1 from public.booking_visits visit where visit.occurrence_id = occurrence.id) then
    raise exception 'Visit execution requires admin review before reassignment';
  end if;
  perform 1 from public.cook_profiles where id = p_cook_id for update;
  if not found or not exists (
    select 1 from public.find_available_cooks_for_occurrence(p_booking_id, p_occurrence_id)
    where id = p_cook_id
  ) then raise exception 'The selected cook is not eligible or available'; end if;
  perform set_config('request.jwt.claim.sub', p_admin_id::text, true);
  perform set_config('rasoigo.occurrence_event_reason', btrim(p_reason), true);
  update public.booking_occurrences set assigned_cook_id = p_cook_id where id = p_occurrence_id;
  perform set_config('request.jwt.claim.sub', coalesce(saved_subject, ''), true);
  perform set_config('rasoigo.occurrence_event_reason', coalesce(saved_reason, ''), true);
end;
$$;
revoke all on function public.reassign_assigned_booking_occurrence(uuid, uuid, date, uuid, uuid, uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.reassign_assigned_booking_occurrence(uuid, uuid, date, uuid, uuid, uuid, text)
  to service_role;

create table public.occurrence_revalidation_results (
  occurrence_id uuid primary key references public.booking_occurrences(id) on delete restrict,
  checked_cook_id uuid references public.cook_profiles(id) on delete restrict,
  checked_status text not null,
  checked_at timestamptz not null,
  route_revision bigint not null,
  checked_within_48_hours boolean not null,
  status text not null check (status in ('eligible', 'exception')),
  reason text
);
alter table public.occurrence_revalidation_results enable row level security;
revoke all on public.occurrence_revalidation_results from public, anon, authenticated, service_role;
grant select on public.occurrence_revalidation_results to service_role;

create function public.admin_legacy_recurring_occurrence_exceptions()
returns setof public.recurring_occurrence_exceptions
language sql stable security definer set search_path = ''
as $$
  select e.* from public.recurring_occurrence_exceptions e
  where not exists (select 1 from public.booking_occurrences o where o.booking_id = e.booking_id);
$$;
revoke all on function public.admin_legacy_recurring_occurrence_exceptions()
  from public, anon, authenticated, service_role;
grant execute on function public.admin_legacy_recurring_occurrence_exceptions() to service_role;

create function public.admin_occurrence_revalidation_exceptions()
returns table (
  id uuid, booking_id uuid, service_date date, start_time time, end_time time,
  duration_minutes integer, status text, assigned_cook_id uuid, reason text,
  checked_at timestamptz, booking_status text
)
language sql stable security definer set search_path = ''
as $$
  select o.id, o.booking_id, o.service_date, o.start_time, o.end_time, o.duration_minutes,
    o.status, o.assigned_cook_id,
    case when r.checked_cook_id is distinct from o.assigned_cook_id
        or r.checked_status is distinct from o.status
      then 'Assignment changed since the last check; revalidation is pending.'
      else r.reason end,
    r.checked_at, b.status
  from public.occurrence_revalidation_results r
  join public.booking_occurrences o on o.id = r.occurrence_id
  join public.customer_bookings b on b.id = o.booking_id
  where b.status = 'confirmed' and o.status in ('planned', 'scheduled')
    and (r.status = 'exception' or r.checked_cook_id is distinct from o.assigned_cook_id
      or r.checked_status is distinct from o.status);
$$;
revoke all on function public.admin_occurrence_revalidation_exceptions()
  from public, anon, authenticated, service_role;
grant execute on function public.admin_occurrence_revalidation_exceptions() to service_role;

create or replace function public.run_recurring_revalidation()
returns integer language plpgsql security definer set search_path = ''
as $$
declare
  item record;
  booking public.customer_bookings%rowtype;
  individual public.booking_occurrences%rowtype;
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

  for item in
    select e.booking_id, e.service_date from public.recurring_occurrence_exceptions e
    where e.status = 'open'
      and not exists (select 1 from public.booking_occurrences o where o.booking_id = e.booking_id)
    order by e.booking_id, e.service_date
  loop
    select * into booking from public.customer_bookings where id = item.booking_id for update;
    if exists (select 1 from public.booking_occurrences o where o.booking_id = booking.id) then
      continue;
    end if;
    if booking.status <> 'confirmed' or booking.schedule_type <> 'recurring'
      or not public.booking_visit_matches_schedule(booking.id, item.service_date) then
      update public.recurring_occurrence_exceptions
      set status = 'resolved', updated_at = clock_timestamp()
      where booking_id = booking.id and service_date = item.service_date and status = 'open';
      if found then
        insert into public.recurring_occurrence_exception_audit (booking_id, service_date, cook_id, action, reason)
        select booking_id, service_date, cook_id, 'resolved', 'Booking no longer includes this occurrence'
        from public.recurring_occurrence_exceptions
        where booking_id = booking.id and service_date = item.service_date;
      end if;
    end if;
  end loop;

  for item in
    select b.id, d.day::date as service_date
    from public.customer_bookings b
    cross join lateral generate_series(
      (statement_timestamp() at time zone 'Asia/Kolkata')::date,
      (statement_timestamp() at time zone 'Asia/Kolkata')::date + 28, interval '1 day'
    ) d(day)
    left join public.recurring_occurrence_revalidations prior
      on prior.booking_id = b.id and prior.service_date = d.day::date
    where b.status = 'confirmed' and b.schedule_type = 'recurring'
      and not exists (select 1 from public.booking_occurrences o where o.booking_id = b.id)
      and ((d.day::date + b.start_time) at time zone 'Asia/Kolkata') > statement_timestamp()
      and ((d.day::date + b.start_time) at time zone 'Asia/Kolkata') <= statement_timestamp() + interval '28 days'
      and public.booking_visit_matches_schedule(b.id, d.day::date)
      and (prior.booking_id is null or prior.route_revision <> current_revision
        or (prior.checked_at at time zone 'Asia/Kolkata')::date < (statement_timestamp() at time zone 'Asia/Kolkata')::date
        or (not prior.checked_within_48_hours
          and ((d.day::date + b.start_time) at time zone 'Asia/Kolkata') <= statement_timestamp() + interval '48 hours'))
    order by b.id, d.day
  loop
    select * into booking from public.customer_bookings where id = item.id for update;
    if booking.status <> 'confirmed' or booking.schedule_type <> 'recurring'
      or exists (select 1 from public.booking_occurrences o where o.booking_id = booking.id)
      or not public.booking_visit_matches_schedule(booking.id, item.service_date)
      or ((item.service_date + booking.start_time) at time zone 'Asia/Kolkata') <= statement_timestamp()
    then continue; end if;
    assigned_cook := public.occurrence_assigned_cook(booking.id, item.service_date);
    perform 1 from public.cook_profiles where id = assigned_cook for update;
    due_48 := ((item.service_date + booking.start_time) at time zone 'Asia/Kolkata')
      <= statement_timestamp() + interval '48 hours';
    failure_reason := null;
    perform set_config('request.jwt.claim.sub', booking.customer_id::text, true);
    begin
      select exists (
        select 1 from public.find_available_cooks_internal(
          booking.address_id, booking.cuisine, 'one_time', item.service_date,
          null, null, booking.start_time, booking.end_time, booking.id
        ) candidate where candidate.id = assigned_cook
      ) into eligible;
    exception when others then
      eligible := false;
      failure_reason := 'The eligibility check could not complete. Review booking and travel configuration.';
      raise warning 'Recurring eligibility check failed for booking %, date %: %', booking.id, item.service_date, sqlerrm;
    end;
    perform set_config('request.jwt.claim.sub', coalesce(previous_subject, ''), true);
    if exists (select 1 from jsonb_array_elements(booking.selected_items) menu_item
        where menu_item->>'dietaryType' = 'non_vegetarian')
      and not exists (select 1 from public.cook_profiles cook where cook.id = assigned_cook and cook.can_cook_non_veg)
    then eligible := false; end if;
    if not eligible and failure_reason is null then
      if (select count(*) from public.cook_documents document
          where document.cook_id = assigned_cook and document.is_current
            and document.status = 'approved'
            and (document.expires_on is null or document.expires_on >= item.service_date)) <> 4 then
        failure_reason := 'Required cook documents are missing, unapproved or expired for this date.';
      elsif exists (select 1 from public.cook_leave_requests leave
          where leave.cook_id = assigned_cook and leave.status = 'approved'
            and leave.leave_date = item.service_date
            and leave.start_time < booking.end_time and leave.end_time > booking.start_time) then
        failure_reason := 'Approved leave overlaps this visit.';
      else
        failure_reason := 'Assigned cook failed the eligibility check: review coverage, schedule and travel.';
      end if;
    end if;
    insert into public.recurring_occurrence_revalidations (
      booking_id, service_date, cook_id, checked_at, route_revision, checked_within_48_hours, status, reason
    ) values (booking.id, item.service_date, assigned_cook, clock_timestamp(), current_revision,
      due_48, case when eligible then 'eligible' else 'exception' end, failure_reason)
    on conflict (booking_id, service_date) do update set
      cook_id = excluded.cook_id, checked_at = excluded.checked_at,
      route_revision = excluded.route_revision, checked_within_48_hours = excluded.checked_within_48_hours,
      status = excluded.status, reason = excluded.reason;
    select status into previous_status from public.recurring_occurrence_exceptions
      where booking_id = booking.id and service_date = item.service_date;
    if not eligible then
      insert into public.recurring_occurrence_exceptions (booking_id, service_date, cook_id, reason, status)
      values (booking.id, item.service_date, assigned_cook, failure_reason, 'open')
      on conflict (booking_id, service_date) do update set
        cook_id = excluded.cook_id, reason = excluded.reason, status = 'open', updated_at = clock_timestamp();
      if previous_status is distinct from 'open' then
        insert into public.recurring_occurrence_exception_audit (booking_id, service_date, cook_id, action, reason)
        values (booking.id, item.service_date, assigned_cook,
          case when previous_status is null then 'opened' else 'reopened' end, failure_reason);
      end if;
    elsif previous_status = 'open' then
      update public.recurring_occurrence_exceptions
      set status = 'resolved', cook_id = assigned_cook, updated_at = clock_timestamp()
      where booking_id = booking.id and service_date = item.service_date;
      insert into public.recurring_occurrence_exception_audit (booking_id, service_date, cook_id, action, reason)
      values (booking.id, item.service_date, assigned_cook, 'resolved', 'Eligibility check passed');
    end if;
    processed := processed + 1;
  end loop;

  for item in
    select o.id, o.booking_id
    from public.booking_occurrences o
    join public.customer_bookings b on b.id = o.booking_id
    left join public.occurrence_revalidation_results r on r.occurrence_id = o.id
    where b.status = 'confirmed' and b.schedule_type = 'recurring'
      and o.status in ('planned', 'scheduled')
      and ((o.service_date + o.start_time) at time zone 'Asia/Kolkata') > statement_timestamp()
      and ((o.service_date + o.start_time) at time zone 'Asia/Kolkata') <= statement_timestamp() + interval '28 days'
      and (r.occurrence_id is null or r.route_revision <> current_revision
        or r.checked_cook_id is distinct from o.assigned_cook_id or r.checked_status is distinct from o.status
        or (r.checked_at at time zone 'Asia/Kolkata')::date < (statement_timestamp() at time zone 'Asia/Kolkata')::date
        or (not r.checked_within_48_hours
          and ((o.service_date + o.start_time) at time zone 'Asia/Kolkata') <= statement_timestamp() + interval '48 hours'))
    order by o.booking_id, o.id
  loop
    select * into booking from public.customer_bookings where id = item.booking_id for update;
    select * into individual from public.booking_occurrences
      where id = item.id and booking_id = booking.id for update;
    if booking.status <> 'confirmed' or booking.schedule_type <> 'recurring'
      or individual.status not in ('planned', 'scheduled')
      or ((individual.service_date + individual.start_time) at time zone 'Asia/Kolkata') <= statement_timestamp()
    then continue; end if;
    assigned_cook := individual.assigned_cook_id;
    if assigned_cook is not null then
      perform 1 from public.cook_profiles where id = assigned_cook for update;
    end if;
    due_48 := ((individual.service_date + individual.start_time) at time zone 'Asia/Kolkata')
      <= statement_timestamp() + interval '48 hours';
    failure_reason := null;
    eligible := false;
    if assigned_cook is null then
      failure_reason := 'No cook is assigned to this individual visit.';
    elsif individual.status <> 'scheduled' then
      failure_reason := 'This individual visit has an inconsistent assignment status.';
    else
      begin
        select exists (
          select 1 from public.find_available_cooks_for_occurrence(booking.id, individual.id)
          where id = assigned_cook
        ) into eligible;
      exception when others then
        failure_reason := 'The eligibility check could not complete. Review booking and travel configuration.';
        raise warning 'Occurrence eligibility check failed for occurrence %: %', individual.id, sqlerrm;
      end;
      if not eligible and failure_reason is null then
        failure_reason := 'Assigned cook is not eligible or available; review documents, leave, coverage and travel.';
      end if;
    end if;
    insert into public.occurrence_revalidation_results (
      occurrence_id, checked_cook_id, checked_status, checked_at, route_revision,
      checked_within_48_hours, status, reason
    ) values (individual.id, assigned_cook, individual.status, clock_timestamp(), current_revision,
      due_48, case when eligible then 'eligible' else 'exception' end, failure_reason)
    on conflict (occurrence_id) do update set
      checked_cook_id = excluded.checked_cook_id, checked_status = excluded.checked_status,
      checked_at = excluded.checked_at, route_revision = excluded.route_revision,
      checked_within_48_hours = excluded.checked_within_48_hours,
      status = excluded.status, reason = excluded.reason;
    processed := processed + 1;
  end loop;
  return processed;
end;
$$;

commit;
