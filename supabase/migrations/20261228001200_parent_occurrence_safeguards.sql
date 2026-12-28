begin;

alter table public.booking_occurrences
  drop constraint booking_occurrences_status_check,
  add constraint booking_occurrences_status_check
    check (status in ('planned', 'scheduled', 'completed', 'cancelled')),
  drop constraint scheduled_occurrence_has_cook,
  add constraint scheduled_occurrence_has_cook
    check (status in ('planned', 'cancelled') or assigned_cook_id is not null) not valid;

alter table public.booking_occurrence_assignment_events
  drop constraint booking_occurrence_assignment_events_previous_status_check,
  add constraint booking_occurrence_assignment_events_previous_status_check
    check (previous_status is null or previous_status in ('planned', 'scheduled', 'completed', 'cancelled')),
  drop constraint booking_occurrence_assignment_events_new_status_check,
  add constraint booking_occurrence_assignment_events_new_status_check
    check (new_status is null or new_status in ('planned', 'scheduled', 'completed', 'cancelled'));

create table public.booking_parent_change_events (
  id bigint generated always as identity primary key,
  booking_id uuid not null references public.customer_bookings(id) on delete restrict,
  actor_id uuid not null references auth.users(id) on delete restrict,
  previous_status text not null,
  new_status text not null,
  reason text not null check (char_length(btrim(reason)) between 1 and 500),
  affected_occurrences integer not null check (affected_occurrences >= 0),
  created_at timestamptz not null default clock_timestamp()
);
alter table public.booking_parent_change_events enable row level security;
revoke all on public.booking_parent_change_events from public, anon, authenticated, service_role;
grant select on public.booking_parent_change_events to service_role;
create trigger booking_parent_change_events_immutable
before update or delete on public.booking_parent_change_events
for each row execute function public.reject_occurrence_assignment_event_changes();

create or replace function public.protect_parent_occurrences()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  affected integer;
  saved_reason text := current_setting('rasoigo.occurrence_event_reason', true);
begin
  if not exists (select 1 from public.booking_occurrences where booking_id = old.id) then
    return new;
  end if;

  if row(new.customer_id, new.address_id, new.cook_id, new.cuisine, new.party_size,
         new.schedule_type, new.service_date, new.subscription_start_date, new.weekdays,
         new.recurrence_frequency, new.start_time, new.end_time,
         new.assignment_mode, new.selected_items)
     is distinct from
     row(old.customer_id, old.address_id, old.cook_id, old.cuisine, old.party_size,
         old.schedule_type, old.service_date, old.subscription_start_date, old.weekdays,
         old.recurrence_frequency, old.start_time, old.end_time,
         old.assignment_mode, old.selected_items)
  then
    raise exception 'Contact support before changing a booking with individual visits';
  end if;
  if new.status is not distinct from old.status then
    return new;
  end if;
  if old.status <> 'confirmed' or new.status <> 'cancelled'
    or auth.uid() is distinct from old.customer_id then
    raise exception 'This booking status change is not available';
  end if;
  if exists (
    select 1 from public.booking_occurrences as occurrence
    left join public.booking_visits as visit on visit.occurrence_id = occurrence.id
    where occurrence.booking_id = old.id
      and (
        (visit.completed_at is null and (visit.arrived_at is not null or visit.started_at is not null))
        or (occurrence.status = 'scheduled'
          and ((occurrence.service_date + occurrence.start_time) at time zone 'Asia/Kolkata') <= statement_timestamp()
          and ((occurrence.service_date + occurrence.end_time) at time zone 'Asia/Kolkata') > statement_timestamp())
      )
  ) then
    raise exception 'Contact support before cancelling a visit in progress';
  end if;

  perform set_config('rasoigo.occurrence_event_reason', 'Customer cancelled booking', true);
  update public.booking_occurrences as occurrence
  set status = 'cancelled', assigned_cook_id = null
  where occurrence.booking_id = old.id
    and occurrence.status in ('planned', 'scheduled')
    and ((occurrence.service_date + occurrence.start_time) at time zone 'Asia/Kolkata') > statement_timestamp()
    and not exists (
      select 1 from public.booking_visits as visit
      where visit.occurrence_id = occurrence.id and visit.completed_at is not null
    );
  get diagnostics affected = row_count;
  perform set_config('rasoigo.occurrence_event_reason', coalesce(saved_reason, ''), true);

  insert into public.booking_parent_change_events
    (booking_id, actor_id, previous_status, new_status, reason, affected_occurrences)
  values (old.id, auth.uid(), old.status, new.status, 'Customer cancelled booking', affected);
  return new;
end;
$$;
revoke all on function public.protect_parent_occurrences() from public, anon, authenticated, service_role;
create trigger protect_parent_occurrences
before update on public.customer_bookings for each row
execute function public.protect_parent_occurrences();

create or replace function public.cancel_customer_booking(p_booking_id uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  booking public.customer_bookings%rowtype;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select * into booking from public.customer_bookings
  where id = p_booking_id and customer_id = auth.uid() for update;
  if not found then raise exception 'Booking not found'; end if;
  if booking.status = 'cancelled' then return booking.id; end if;
  if booking.status <> 'confirmed' then raise exception 'Booking is no longer confirmed'; end if;
  if not public.customer_booking_change_window_open(
    booking.schedule_type, booking.service_date, booking.subscription_start_date,
    booking.weekdays, booking.start_time
  ) then raise exception 'Changes are only allowed until 2 hours before the next visit'; end if;
  update public.customer_bookings set status = 'cancelled' where id = booking.id;
  return booking.id;
end;
$$;

create function public.customer_occurrence_summaries(p_booking_ids uuid[])
returns table (
  booking_id uuid, planned_count bigint, scheduled_count bigint,
  completed_count bigint, cancelled_count bigint, future_cancellable_count bigint
)
language sql stable security definer set search_path = ''
as $$
  select booking.id,
    count(*) filter (where occurrence.status = 'planned'),
    count(*) filter (where occurrence.status = 'scheduled'),
    count(*) filter (where occurrence.status = 'completed'),
    count(*) filter (where occurrence.status = 'cancelled'),
    count(*) filter (where occurrence.status in ('planned', 'scheduled')
      and ((occurrence.service_date + occurrence.start_time) at time zone 'Asia/Kolkata') > statement_timestamp()
      and not exists (select 1 from public.booking_visits as visit
        where visit.occurrence_id = occurrence.id and visit.completed_at is not null))
  from public.customer_bookings as booking
  left join public.booking_occurrences as occurrence on occurrence.booking_id = booking.id
  where auth.uid() is not null and booking.customer_id = auth.uid()
    and booking.id = any(p_booking_ids)
  group by booking.id;
$$;
revoke all on function public.customer_occurrence_summaries(uuid[]) from public, anon, authenticated, service_role;
grant execute on function public.customer_occurrence_summaries(uuid[]) to authenticated;

alter function public.find_available_cooks_for_occurrence(uuid, uuid)
  rename to find_available_cooks_before_cancelled_occurrences;
revoke all on function public.find_available_cooks_before_cancelled_occurrences(uuid, uuid)
  from public, anon, authenticated, service_role;
create function public.find_available_cooks_for_occurrence(p_booking_id uuid, p_occurrence_id uuid)
returns table (
  occurrence_id uuid, service_date date, start_time time, duration_minutes integer,
  id uuid, display_name text, supported_cuisines text[], service_postal_codes text[],
  available_weekdays smallint[], available_from time, available_to time
)
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.booking_occurrences as occurrence
    where occurrence.id = p_occurrence_id and occurrence.booking_id = p_booking_id
      and occurrence.status in ('planned', 'scheduled')) then
    raise exception 'Occurrence not found or booking unavailable';
  end if;
  return query select * from public.find_available_cooks_before_cancelled_occurrences(p_booking_id, p_occurrence_id);
end;
$$;
revoke all on function public.find_available_cooks_for_occurrence(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function public.find_available_cooks_for_occurrence(uuid, uuid) to service_role;

commit;
