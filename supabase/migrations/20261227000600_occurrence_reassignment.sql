begin;

create table public.booking_occurrence_assignments (
  booking_id uuid not null references public.customer_bookings(id) on delete restrict,
  service_date date not null,
  original_cook_id uuid not null references public.cook_profiles(id) on delete restrict,
  assigned_cook_id uuid not null references public.cook_profiles(id) on delete restrict,
  status text not null check (status in ('original', 'reassigned')),
  updated_at timestamptz not null default clock_timestamp(),
  primary key (booking_id, service_date),
  check ((status = 'original') = (assigned_cook_id = original_cook_id))
);
create index booking_occurrence_assigned_date_idx
  on public.booking_occurrence_assignments (assigned_cook_id, service_date);

create table public.booking_occurrence_assignment_audit (
  id bigint generated always as identity primary key,
  booking_id uuid not null references public.customer_bookings(id) on delete restrict,
  service_date date not null,
  original_cook_id uuid not null references public.cook_profiles(id) on delete restrict,
  previous_cook_id uuid not null references public.cook_profiles(id) on delete restrict,
  new_cook_id uuid not null references public.cook_profiles(id) on delete restrict,
  previous_status text not null check (previous_status in ('original', 'reassigned')),
  new_status text not null check (new_status in ('original', 'reassigned')),
  reason text not null check (char_length(btrim(reason)) between 1 and 500),
  actor_id uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default clock_timestamp()
);

alter table public.booking_occurrence_assignments enable row level security;
alter table public.booking_occurrence_assignment_audit enable row level security;
revoke all on public.booking_occurrence_assignments, public.booking_occurrence_assignment_audit
  from public, anon, authenticated;
grant select on public.booking_occurrence_assignments to authenticated, service_role;
grant select on public.booking_occurrence_assignment_audit to service_role;
create policy "Cooks can view their occurrence assignments"
  on public.booking_occurrence_assignments for select to authenticated
  using (original_cook_id = (select auth.uid()) or assigned_cook_id = (select auth.uid()));

create function public.occurrence_assigned_cook(p_booking_id uuid, p_service_date date)
returns uuid language sql stable security definer set search_path = ''
as $$
  select coalesce(assignment.assigned_cook_id, booking.cook_id)
  from public.customer_bookings as booking
  left join public.booking_occurrence_assignments as assignment
    on assignment.booking_id = booking.id and assignment.service_date = p_service_date
  where booking.id = p_booking_id;
$$;
revoke all on function public.occurrence_assigned_cook(uuid, date) from public, anon, authenticated;

create function public.is_assigned_occurrence_cook(p_booking_id uuid, p_service_date date)
returns boolean language sql stable security definer set search_path = ''
as $$
  select auth.uid() is not null
    and public.occurrence_assigned_cook(p_booking_id, p_service_date) = auth.uid();
$$;
revoke all on function public.is_assigned_occurrence_cook(uuid, date) from public, anon;
grant execute on function public.is_assigned_occurrence_cook(uuid, date) to authenticated;

create policy "Replacement cooks can view assigned bookings"
  on public.customer_bookings for select to authenticated
  using (status = 'confirmed' and exists (
    select 1 from public.booking_occurrence_assignments as assignment
    where assignment.booking_id = customer_bookings.id
      and assignment.assigned_cook_id = (select auth.uid())
  ));
create policy "Replacement cooks can view assigned booking addresses"
  on public.customer_addresses for select to authenticated
  using (exists (
    select 1 from public.customer_bookings as booking
    join public.booking_occurrence_assignments as assignment on assignment.booking_id = booking.id
    where booking.address_id = customer_addresses.id and booking.status = 'confirmed'
      and assignment.assigned_cook_id = (select auth.uid())
  ));
create policy "Replacement cooks can view assigned booking destinations"
  on public.booking_destinations for select to authenticated
  using (confirmed_at > statement_timestamp() - interval '720 hours'
    and confirmed_at <= statement_timestamp() and exists (
      select 1 from public.customer_bookings as booking
      join public.booking_occurrence_assignments as assignment on assignment.booking_id = booking.id
      join public.cook_profiles as cook on cook.id = assignment.assigned_cook_id
      where booking.id = booking_destinations.booking_id and booking.status = 'confirmed'
        and assignment.assigned_cook_id = (select auth.uid()) and cook.is_active
    ));
drop policy "Assigned cooks can view booking visits" on public.booking_visits;
create policy "Assigned cooks can view booking visits"
  on public.booking_visits for select to authenticated
  using (public.is_assigned_occurrence_cook(booking_id, service_date));

alter function public.find_available_cooks_internal(
  uuid, text, text, date, date, smallint[], time, time, uuid
) rename to find_available_cooks_before_occurrence_assignments;
revoke all on function public.find_available_cooks_before_occurrence_assignments(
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
  from public.find_available_cooks_before_occurrence_assignments(
    p_address_id, p_cuisine, p_schedule_type, p_service_date, p_subscription_start_date,
    p_weekdays, p_start_time, p_end_time, p_exclude_booking_id
  ) as available
  where not exists (
    select 1
    from public.booking_occurrence_assignments as assignment
    join public.customer_bookings as booking on booking.id = assignment.booking_id
    join public.platform_settings as buffer on buffer.key = 'rise_visit_buffer_minutes'
    where assignment.assigned_cook_id = available.id
      and assignment.status = 'reassigned' and booking.status = 'confirmed'
      and booking.id is distinct from p_exclude_booking_id
      and public.leave_matches_schedule(assignment.service_date, p_schedule_type,
        p_service_date, p_subscription_start_date, p_weekdays)
      and (
        (booking.start_time < p_end_time and booking.end_time > p_start_time)
        or (booking.end_time <= p_start_time and not public.booking_travel_leg_fits(
          booking.address_id, p_address_id, p_start_time - booking.end_time, buffer.numeric_value::integer))
        or (booking.start_time >= p_end_time and not public.booking_travel_leg_fits(
          p_address_id, booking.address_id, booking.start_time - p_end_time, buffer.numeric_value::integer))
      )
  )
  and not exists (
    select 1
    from public.booking_occurrence_assignments as away
    join public.customer_bookings as away_booking on away_booking.id = away.booking_id
    join public.platform_settings as buffer on buffer.key = 'rise_visit_buffer_minutes'
    where away.original_cook_id = available.id and away.status = 'reassigned'
      and away_booking.status = 'confirmed'
      and away.booking_id is distinct from p_exclude_booking_id
      and public.leave_matches_schedule(away.service_date, p_schedule_type,
        p_service_date, p_subscription_start_date, p_weekdays)
      and exists (
        select 1 from public.customer_bookings as actual
        left join public.booking_occurrence_assignments as actual_assignment
          on actual_assignment.booking_id = actual.id and actual_assignment.service_date = away.service_date
        where actual.status = 'confirmed' and actual.id is distinct from p_exclude_booking_id
          and coalesce(actual_assignment.assigned_cook_id, actual.cook_id) = available.id
          and public.leave_matches_schedule(away.service_date, actual.schedule_type,
            actual.service_date, actual.subscription_start_date, actual.weekdays)
          and (
            (actual.start_time < p_end_time and actual.end_time > p_start_time)
            or (
              ((actual.end_time <= p_start_time and not public.booking_travel_leg_fits(
                  actual.address_id, p_address_id, p_start_time - actual.end_time, buffer.numeric_value::integer))
               or (actual.start_time >= p_end_time and not public.booking_travel_leg_fits(
                  p_address_id, actual.address_id, actual.start_time - p_end_time, buffer.numeric_value::integer)))
              and not exists (
                select 1 from public.customer_bookings as nearer
                left join public.booking_occurrence_assignments as nearer_assignment
                  on nearer_assignment.booking_id = nearer.id and nearer_assignment.service_date = away.service_date
                where nearer.status = 'confirmed' and nearer.id is distinct from p_exclude_booking_id
                  and nearer.id <> actual.id
                  and coalesce(nearer_assignment.assigned_cook_id, nearer.cook_id) = available.id
                  and public.leave_matches_schedule(away.service_date, nearer.schedule_type,
                    nearer.service_date, nearer.subscription_start_date, nearer.weekdays)
                  and ((actual.end_time <= p_start_time and nearer.end_time > actual.end_time
                        and nearer.end_time <= p_start_time)
                    or (actual.start_time >= p_end_time and nearer.start_time < actual.start_time
                        and nearer.start_time >= p_end_time))
              )
            )
          )
      )
  );
$$;
revoke all on function public.find_available_cooks_internal(
  uuid, text, text, date, date, smallint[], time, time, uuid
) from public, anon, authenticated;

create function public.protect_occurrence_assignments()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if row(new.status, new.address_id, new.cook_id, new.schedule_type,
         new.subscription_start_date, new.weekdays, new.recurrence_frequency,
         new.start_time, new.end_time, new.selected_items)
       is distinct from
     row(old.status, old.address_id, old.cook_id, old.schedule_type,
         old.subscription_start_date, old.weekdays, old.recurrence_frequency,
         old.start_time, old.end_time, old.selected_items)
  then
    if exists (select 1 from public.booking_occurrence_assignments as assignment
      where assignment.booking_id = old.id and assignment.status = 'reassigned'
        and assignment.service_date >= (statement_timestamp() at time zone 'Asia/Kolkata')::date)
    then
      raise exception 'Contact support before changing a series with reassigned visits';
    end if;
    delete from public.booking_occurrence_assignments as assignment
    where assignment.booking_id = old.id and assignment.status = 'original'
      and assignment.service_date >= (statement_timestamp() at time zone 'Asia/Kolkata')::date;
  end if;
  return new;
end;
$$;
revoke all on function public.protect_occurrence_assignments() from public, anon, authenticated;
create trigger protect_occurrence_assignments
before update on public.customer_bookings for each row
execute function public.protect_occurrence_assignments();

create function public.reassign_booking_occurrence(
  p_booking_id uuid, p_service_date date, p_cook_id uuid, p_admin_id uuid, p_reason text
)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  booking public.customer_bookings%rowtype;
  previous_cook uuid;
  previous_status text;
  next_status text;
  saved_subject text := current_setting('request.jwt.claim.sub', true);
  eligible boolean;
begin
  if p_booking_id is null or p_service_date is null or p_cook_id is null or p_admin_id is null
    or p_reason is null or char_length(btrim(p_reason)) not between 1 and 500 then
    raise exception 'Invalid reassignment details';
  end if;
  select * into booking from public.customer_bookings where id = p_booking_id for update;
  if not found or booking.status <> 'confirmed' or booking.schedule_type <> 'recurring'
    or ((p_service_date + booking.start_time) at time zone 'Asia/Kolkata') <= statement_timestamp()
    or not public.booking_visit_matches_schedule(p_booking_id, p_service_date)
  then raise exception 'Choose a future scheduled recurring visit'; end if;

  perform 1 from public.cook_profiles
  where id in (booking.cook_id, p_cook_id,
    public.occurrence_assigned_cook(p_booking_id, p_service_date))
  order by id for update;
  previous_cook := public.occurrence_assigned_cook(p_booking_id, p_service_date);
  if previous_cook = p_cook_id then raise exception 'Cook is already assigned'; end if;
  if exists (select 1 from public.booking_visits as visit
    where visit.booking_id = p_booking_id and visit.service_date = p_service_date
      and (visit.arrived_at is not null or visit.started_at is not null or visit.completed_at is not null))
  then raise exception 'The visit has already started'; end if;
  previous_status := case when previous_cook = booking.cook_id then 'original' else 'reassigned' end;
  next_status := case when p_cook_id = booking.cook_id then 'original' else 'reassigned' end;
  if exists (select 1 from jsonb_array_elements(booking.selected_items) as item
      where item->>'dietaryType' = 'non_vegetarian')
    and not exists (select 1 from public.cook_profiles as cook
      where cook.id = p_cook_id and cook.can_cook_non_veg)
  then raise exception 'The replacement cook cannot prepare non-vegetarian dishes'; end if;

  -- The customer-owned matcher is called only inside this service-role-only transaction.
  perform set_config('request.jwt.claim.sub', booking.customer_id::text, true);
  begin
    select exists (
      select 1 from public.find_available_cooks_internal(
        booking.address_id, booking.cuisine, 'one_time', p_service_date,
        null, null, booking.start_time, booking.end_time, booking.id
      ) as available where available.id = p_cook_id
    ) into eligible;
  exception when others then
    perform set_config('request.jwt.claim.sub', coalesce(saved_subject, ''), true);
    raise;
  end;
  perform set_config('request.jwt.claim.sub', coalesce(saved_subject, ''), true);
  if not eligible then raise exception 'The replacement cook is not eligible or available'; end if;

  insert into public.booking_occurrence_assignments (
    booking_id, service_date, original_cook_id, assigned_cook_id, status
  ) values (booking.id, p_service_date, booking.cook_id, p_cook_id, next_status)
  on conflict (booking_id, service_date) do update
    set assigned_cook_id = excluded.assigned_cook_id, status = excluded.status,
        updated_at = clock_timestamp();
  insert into public.booking_occurrence_assignment_audit (
    booking_id, service_date, original_cook_id, previous_cook_id, new_cook_id,
    previous_status, new_status, reason, actor_id
  ) values (booking.id, p_service_date, booking.cook_id, previous_cook, p_cook_id,
    previous_status, next_status, btrim(p_reason), p_admin_id);
end;
$$;
revoke all on function public.reassign_booking_occurrence(uuid, date, uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.reassign_booking_occurrence(uuid, date, uuid, uuid, text) to service_role;

alter table public.booking_visits
  add column completed_by_cook_id uuid references public.cook_profiles(id) on delete restrict;

create or replace function public.cook_has_completed_booking_visit(p_booking_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.customer_bookings as booking
    join public.booking_visits as visit on visit.booking_id = booking.id
    where booking.id = p_booking_id and visit.completed_at is not null
      and coalesce(visit.completed_by_cook_id, booking.cook_id) = auth.uid()
  );
$$;
drop policy "Cooks can view bookings with completed visits" on public.customer_bookings;
create policy "Cooks can view bookings with completed visits"
  on public.customer_bookings for select to authenticated
  using (status = 'cancelled' and public.cook_has_completed_booking_visit(id));

create function public.my_completed_cook_visits()
returns table (
  id uuid, booking_id uuid, service_date date, started_at timestamptz,
  completed_at timestamptz, completed_by_cook_id uuid
)
language sql stable security definer set search_path = ''
as $$
  select visit.id, visit.booking_id, visit.service_date, visit.started_at,
    visit.completed_at, visit.completed_by_cook_id
  from public.booking_visits as visit
  join public.customer_bookings as booking on booking.id = visit.booking_id
  where visit.completed_at is not null and auth.uid() is not null
    and coalesce(visit.completed_by_cook_id, booking.cook_id) = auth.uid();
$$;
revoke all on function public.my_completed_cook_visits() from public, anon;
grant execute on function public.my_completed_cook_visits() to authenticated;

create or replace function public.mark_cook_booking_visit_arrived(
  p_booking_id uuid, p_service_date date
)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  visit_id uuid;
  booking_end_time time;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select booking.end_time into booking_end_time
  from public.customer_bookings as booking
  join public.cook_profiles as cook on cook.id = auth.uid()
  where booking.id = p_booking_id and booking.status = 'confirmed'
    and cook.is_active
  for update of booking;
  if not found or not public.is_assigned_occurrence_cook(p_booking_id, p_service_date) then
    raise exception 'Booking not found or unavailable';
  end if;
  if p_service_date is distinct from (statement_timestamp() at time zone 'Asia/Kolkata')::date then
    return 'visit_not_today';
  end if;
  if not public.booking_visit_matches_schedule(p_booking_id, p_service_date) then
    return 'visit_not_scheduled';
  end if;
  if ((p_service_date + booking_end_time) at time zone 'Asia/Kolkata') <= statement_timestamp() then
    return 'visit_window_passed';
  end if;
  insert into public.booking_visits as visit (booking_id, service_date, arrived_at)
  values (p_booking_id, p_service_date, clock_timestamp())
  on conflict (booking_id, service_date) do update
    set arrived_at = coalesce(visit.arrived_at, excluded.arrived_at)
    where visit.completed_at is null
  returning id into visit_id;
  if visit_id is null then return 'visit_completed'; end if;
  return 'arrived';
end;
$$;

create or replace function public.verify_cook_booking_visit_otp(
  p_booking_id uuid, p_service_date date, p_phase text, p_otp text
)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  booking_record public.customer_bookings%rowtype;
  visit_record public.booking_visits%rowtype;
  expected_otp text;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_phase not in ('start', 'end') then raise exception 'Choose a valid verification step'; end if;
  select booking.* into booking_record
  from public.customer_bookings as booking
  where booking.id = p_booking_id and booking.status = 'confirmed'
  for update of booking;
  if not found or not public.is_assigned_occurrence_cook(p_booking_id, p_service_date) then
    raise exception 'Booking not found or unavailable';
  end if;
  if not public.booking_visit_matches_schedule(p_booking_id, p_service_date) then
    return 'visit_not_scheduled';
  end if;
  select visit.* into visit_record
  from public.booking_visits as visit
  where visit.booking_id = p_booking_id and visit.service_date = p_service_date for update;
  if not found then return 'visit_not_prepared'; end if;
  if p_phase = 'start' then
    if visit_record.started_at is not null then return 'already_started'; end if;
    if visit_record.completed_at is not null then return 'already_completed'; end if;
    if ((p_service_date + booking_record.start_time) at time zone 'Asia/Kolkata') > statement_timestamp() then
      return 'visit_not_started';
    end if;
    if ((p_service_date + booking_record.end_time) at time zone 'Asia/Kolkata') <= statement_timestamp() then
      return 'visit_window_passed';
    end if;
    if visit_record.start_code_attempts >= 5 then return 'too_many_attempts'; end if;
    select codes.start_otp into expected_otp
    from public.booking_visit_codes as codes where codes.visit_id = visit_record.id;
    if p_otp is null or p_otp !~ '^[0-9]{6}$' or p_otp is distinct from expected_otp then
      update public.booking_visits as visit set start_code_attempts = visit.start_code_attempts + 1
      where visit.id = visit_record.id;
      return 'incorrect_code';
    end if;
    update public.booking_visits as visit set started_at = clock_timestamp() where visit.id = visit_record.id;
    update public.booking_visit_codes as codes set start_otp = null where codes.visit_id = visit_record.id;
    return 'start_verified';
  end if;
  if visit_record.completed_at is not null then return 'already_completed'; end if;
  if visit_record.started_at is null then return 'start_required'; end if;
  if visit_record.end_code_attempts >= 5 then return 'too_many_attempts'; end if;
  select codes.end_otp into expected_otp
  from public.booking_visit_codes as codes where codes.visit_id = visit_record.id;
  if p_otp is null or p_otp !~ '^[0-9]{6}$' or p_otp is distinct from expected_otp then
    update public.booking_visits as visit set end_code_attempts = visit.end_code_attempts + 1
    where visit.id = visit_record.id;
    return 'incorrect_code';
  end if;
  update public.booking_visits as visit
  set completed_at = clock_timestamp(), completed_by_cook_id = auth.uid()
  where visit.id = visit_record.id;
  delete from public.booking_visit_codes as codes where codes.visit_id = visit_record.id;
  return 'visit_completed';
end;
$$;

create or replace function public.unpaid_cook_payout_visits()
returns table (visit_id uuid, booking_id uuid, cook_id uuid, service_date date)
language sql security definer set search_path = ''
as $$
  select visit.id, booking.id, coalesce(visit.completed_by_cook_id, booking.cook_id), visit.service_date
  from public.booking_visits as visit
  join public.customer_bookings as booking on booking.id = visit.booking_id
  cross join public.cook_payout_visit_policy as policy
  where visit.started_at is not null
    and visit.completed_at >= policy.linked_visits_from
    and visit.completed_at <= statement_timestamp()
    and not exists (
      select 1 from public.cook_payout_visits as paid where paid.visit_id = visit.id
    )
  order by visit.service_date desc, visit.id;
$$;

create or replace function public.record_cook_payout_for_visits(
  p_cook_id uuid, p_amount numeric, p_period_label text, p_reference_note text,
  p_recorded_by uuid, p_visit_ids uuid[]
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  payout_id uuid;
  matched_visits integer;
begin
  if p_cook_id is null or p_recorded_by is null or p_amount is null
    or p_amount < 0 or p_amount > 9999999999.99
    or p_period_label is null or char_length(btrim(p_period_label)) not between 1 and 100
    or char_length(p_reference_note) > 500
    or p_visit_ids is null or cardinality(p_visit_ids) = 0
    or array_position(p_visit_ids, null) is not null
    or cardinality(p_visit_ids) <> (select count(distinct id) from unnest(p_visit_ids) as id)
  then raise exception 'Invalid payout details'; end if;
  perform visit.id
  from public.booking_visits as visit
  join public.customer_bookings as booking on booking.id = visit.booking_id
  cross join public.cook_payout_visit_policy as policy
  where visit.id = any(p_visit_ids)
    and coalesce(visit.completed_by_cook_id, booking.cook_id) = p_cook_id
    and visit.started_at is not null and visit.completed_at >= policy.linked_visits_from
    and visit.completed_at <= statement_timestamp()
    and not exists (select 1 from public.cook_payout_visits as paid where paid.visit_id = visit.id)
  order by visit.id for update of visit;
  get diagnostics matched_visits = row_count;
  if matched_visits <> cardinality(p_visit_ids) then
    raise exception 'One or more visits cannot be included in this payout';
  end if;
  insert into public.cook_payouts (cook_id, amount, period_label, reference_note, recorded_by)
  values (p_cook_id, p_amount, btrim(p_period_label), nullif(btrim(p_reference_note), ''), p_recorded_by)
  returning id into payout_id;
  insert into public.cook_payout_visits (payout_id, visit_id)
  select payout_id, id from unnest(p_visit_ids) as id;
  return payout_id;
end;
$$;

commit;
