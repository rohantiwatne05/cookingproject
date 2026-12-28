begin;

create extension if not exists btree_gist with schema extensions;
set local search_path = public, extensions;

create table public.booking_occurrences (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.customer_bookings(id) on delete restrict,
  service_date date not null,
  start_time time not null,
  end_time time not null,
  duration_minutes integer generated always as (
    (extract(epoch from (end_time - start_time)) / 60)::integer
  ) stored,
  status text not null default 'planned' check (status in ('planned', 'scheduled', 'completed')),
  assigned_cook_id uuid references public.cook_profiles(id) on delete restrict,
  created_at timestamptz not null default clock_timestamp(),
  check (end_time > start_time and end_time < '24:00'::time),
  check (extract(epoch from (end_time - start_time)) between 60 and 9000),
  check (mod(extract(epoch from (end_time - start_time)), 60) = 0),
  constraint booking_occurrences_no_booking_overlap exclude using gist (
    booking_id with =,
    tsrange(service_date + start_time, service_date + end_time, '[)') with &&
  ),
  constraint booking_occurrences_no_cook_overlap exclude using gist (
    assigned_cook_id with =,
    tsrange(service_date + start_time, service_date + end_time, '[)') with &&
  )
);
create index booking_occurrences_booking_date_idx
  on public.booking_occurrences (booking_id, service_date, start_time);
create index booking_occurrences_cook_date_idx
  on public.booking_occurrences (assigned_cook_id, service_date, start_time)
  where assigned_cook_id is not null;

comment on table public.booking_occurrences is
  'Reserved for occurrence integration; not a booking or cook reservation until the matcher and existing availability paths support these records.';

create table public.booking_occurrence_assignment_events (
  id bigint generated always as identity primary key,
  occurrence_id uuid not null references public.booking_occurrences(id) on delete restrict,
  previous_cook_id uuid references public.cook_profiles(id) on delete restrict,
  assigned_cook_id uuid references public.cook_profiles(id) on delete restrict,
  actor_id uuid not null references auth.users(id) on delete restrict,
  reason text not null check (char_length(btrim(reason)) between 1 and 500),
  created_at timestamptz not null default clock_timestamp(),
  check (previous_cook_id is distinct from assigned_cook_id)
);
create index booking_occurrence_assignment_events_occurrence_idx
  on public.booking_occurrence_assignment_events (occurrence_id, id);

alter table public.booking_occurrences enable row level security;
alter table public.booking_occurrence_assignment_events enable row level security;
revoke all on public.booking_occurrences, public.booking_occurrence_assignment_events
  from public, anon, authenticated, service_role;
grant select on public.booking_occurrences, public.booking_occurrence_assignment_events to service_role;

create function public.reject_occurrence_identity_changes()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.id is distinct from old.id or new.booking_id is distinct from old.booking_id then
    raise exception 'Occurrence identity and booking cannot be changed';
  end if;
  return new;
end;
$$;
revoke all on function public.reject_occurrence_identity_changes()
  from public, anon, authenticated, service_role;
create trigger occurrence_identity_immutable
before update on public.booking_occurrences
for each row execute function public.reject_occurrence_identity_changes();

create function public.reject_occurrence_assignment_event_changes()
returns trigger language plpgsql set search_path = ''
as $$
begin
  raise exception 'Occurrence assignment events are immutable';
end;
$$;
revoke all on function public.reject_occurrence_assignment_event_changes()
  from public, anon, authenticated, service_role;
create trigger occurrence_assignment_events_immutable
before update or delete on public.booking_occurrence_assignment_events
for each row execute function public.reject_occurrence_assignment_event_changes();

create or replace function public.preview_monthly_package_occurrences(
  p_start_date date,
  p_frequency text,
  p_weekly_off smallint,
  p_start_times time[],
  p_durations smallint[]
)
returns table (
  service_date date,
  visit_slot integer,
  start_time time,
  end_time time,
  duration_minutes integer,
  pricing_version integer
)
language plpgsql stable security definer set search_path = ''
as $$
declare
  preview record;
  slots integer;
  slot integer;
  seconds_from_midnight numeric;
begin
  select * into strict preview from public.preview_monthly_package(
    p_start_date, p_frequency, p_weekly_off
  );
  if not preview.schedule_supported then
    raise exception 'Monthly package scheduling is not configured';
  end if;
  slots := case when p_frequency = 'monthly_once' then 1 else 2 end;
  if p_start_times is null or p_durations is null
    or array_ndims(p_start_times) <> 1 or array_ndims(p_durations) <> 1
    or array_lower(p_start_times, 1) <> 1 or array_lower(p_durations, 1) <> 1
    or cardinality(p_start_times) <> slots or cardinality(p_durations) <> slots
    or array_position(p_start_times, null) is not null
    or array_position(p_durations, null) is not null
  then
    raise exception 'Choose a start time and duration for each visit';
  end if;
  for slot in 1..slots loop
    if p_durations[slot] not in (60, 90, 120, 150)
      and not exists (
        select 1 from public.service_duration_options
        where minutes = p_durations[slot] and enabled
      )
    then
      raise exception 'Selected service duration is not available';
    end if;
    seconds_from_midnight := extract(epoch from p_start_times[slot]);
    if seconds_from_midnight + p_durations[slot] * 60 >= 86400 then
      raise exception 'A visit cannot end at or after midnight';
    end if;
  end loop;
  if slots = 2
    and p_start_times[1] < p_start_times[2] + make_interval(mins => p_durations[2])
    and p_start_times[2] < p_start_times[1] + make_interval(mins => p_durations[1])
  then
    raise exception 'Visits for the same booking cannot overlap';
  end if;

  return query
  select p_start_date + day_offset, slot_number,
    p_start_times[slot_number],
    (p_start_times[slot_number] + make_interval(mins => p_durations[slot_number]))::time,
    p_durations[slot_number]::integer, preview.pricing_version
  from generate_series(0, preview.duration_days - 1) as days(day_offset)
  cross join generate_series(1, slots) as visits(slot_number)
  where not (p_start_date + day_offset = any(preview.weekly_off_dates))
  order by day_offset, slot_number;
end;
$$;

commit;
