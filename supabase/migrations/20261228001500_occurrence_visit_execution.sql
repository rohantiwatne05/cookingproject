begin;

alter table public.booking_visits
  add column execution_status text,
  add column execution_cook_id uuid references public.cook_profiles(id) on delete restrict,
  add column arrived_by uuid references auth.users(id) on delete restrict,
  add column verified_at timestamptz,
  add column verified_by uuid references auth.users(id) on delete restrict,
  add column started_by uuid references auth.users(id) on delete restrict,
  add column exception_from_status text,
  add constraint occurrence_execution_status_check check (
    occurrence_id is null or (execution_status is not null and execution_status in
      ('arrived', 'verified', 'in_progress', 'completed', 'cancelled', 'exception')
    )
  ) not valid,
  add constraint occurrence_execution_timestamps_check check (
    occurrence_id is null or (
      (arrived_at is null or arrived_by is not null)
      and (verified_at is null or (arrived_at is not null and arrived_at <= verified_at and verified_by is not null))
      and (started_at is null or (verified_at is not null and verified_at <= started_at and started_by is not null))
      and (completed_at is null or (started_at is not null and started_at <= completed_at and completed_by_cook_id is not null))
      and (verified_by is null or verified_by is distinct from execution_cook_id)
      and (arrived_at is null or execution_cook_id is not null)
      and (execution_status <> 'arrived' or (arrived_at is not null and verified_at is null and started_at is null and completed_at is null))
      and (execution_status <> 'verified' or (verified_at is not null and started_at is null and completed_at is null))
      and (execution_status <> 'in_progress' or (started_at is not null and completed_at is null))
      and (execution_status <> 'completed' or completed_at is not null)
      and (execution_status not in ('cancelled', 'exception') or completed_at is null)
    )
  ) not valid;

alter table public.booking_visits
  add constraint booking_visits_id_occurrence_key unique (id, occurrence_id);

create table public.booking_occurrence_execution_events (
  id bigint generated always as identity primary key,
  occurrence_id uuid not null references public.booking_occurrences(id) on delete restrict,
  visit_id uuid not null references public.booking_visits(id) on delete restrict,
  previous_status text,
  new_status text not null,
  actor_id uuid not null references auth.users(id) on delete restrict,
  reason text not null check (char_length(btrim(reason)) between 1 and 500),
  created_at timestamptz not null default clock_timestamp(),
  foreign key (visit_id, occurrence_id)
    references public.booking_visits (id, occurrence_id) on delete restrict
);
create index booking_occurrence_execution_events_visit_idx
  on public.booking_occurrence_execution_events (visit_id, id);
alter table public.booking_occurrence_execution_events enable row level security;
revoke all on public.booking_occurrence_execution_events from public, anon, authenticated, service_role;
grant select on public.booking_occurrence_execution_events to service_role;
create trigger occurrence_execution_events_immutable
before update or delete on public.booking_occurrence_execution_events
for each row execute function public.reject_occurrence_assignment_event_changes();

create function public.protect_active_occurrence_execution()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if exists (
    select 1 from public.booking_visits visit
    where visit.occurrence_id = old.id
      and visit.execution_status in ('arrived', 'verified', 'in_progress', 'exception')
  ) and (
    new.assigned_cook_id is distinct from old.assigned_cook_id
    or new.status = 'cancelled'
  ) then
    raise exception 'An active visit requires admin review before changing its assignment';
  end if;
  return new;
end;
$$;
revoke all on function public.protect_active_occurrence_execution()
  from public, anon, authenticated, service_role;
create trigger protect_active_occurrence_execution
before update of assigned_cook_id, status on public.booking_occurrences
for each row execute function public.protect_active_occurrence_execution();

create or replace function public.guard_occurrence_visit_identity()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.occurrence_id is distinct from old.occurrence_id then
    raise exception 'Visit identity cannot be changed';
  end if;
  if current_user in ('service_role', 'authenticated', 'anon')
    and ((tg_op <> 'DELETE' and new.occurrence_id is not null)
      or (tg_op <> 'INSERT' and old.occurrence_id is not null))
  then
    raise exception using errcode = '42501',
      message = 'Occurrence visit writes are not enabled';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

create function public.transition_occurrence_visit_internal(
  p_occurrence_id uuid, p_action text, p_actor uuid, p_admin boolean, p_reason text
)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  booking public.customer_bookings%rowtype;
  occurrence public.booking_occurrences%rowtype;
  visit public.booking_visits%rowtype;
  parent_id uuid;
  previous_status text;
  next_status text;
  event_reason text;
  event_time timestamptz;
  saved_reason text := current_setting('rasoigo.occurrence_event_reason', true);
  saved_subject text := current_setting('request.jwt.claim.sub', true);
begin
  if p_occurrence_id is null or p_actor is null or p_action is null
    or (p_reason is not null and char_length(btrim(p_reason)) > 500)
    or not exists (select 1 from auth.users where id = p_actor)
  then raise exception 'Invalid execution request'; end if;
  select booking_id into parent_id from public.booking_occurrences where id = p_occurrence_id;
  if not found then raise exception 'Occurrence not found or unavailable'; end if;
  select * into booking from public.customer_bookings where id = parent_id for update;
  select * into occurrence from public.booking_occurrences
    where id = p_occurrence_id and booking_id = parent_id for update;
  if not found then raise exception 'Occurrence not found or unavailable'; end if;
  select * into visit from public.booking_visits where occurrence_id = occurrence.id for update;

  if p_action in ('arrive', 'start', 'complete') then
    if p_admin or occurrence.assigned_cook_id is distinct from p_actor
      or not exists (select 1 from public.cook_profiles where id = p_actor and is_active)
    then raise exception 'Occurrence not found or unavailable'; end if;
  elsif p_action = 'verify' then
    if p_admin or booking.customer_id is distinct from p_actor
      or occurrence.assigned_cook_id is null or occurrence.assigned_cook_id = p_actor
    then raise exception 'Occurrence not found or unavailable'; end if;
  elsif p_action in ('cancel', 'raise_exception') then
    if not p_admin and booking.customer_id is distinct from p_actor
      and occurrence.assigned_cook_id is distinct from p_actor
      and not coalesce(p_action = 'cancel' and visit.execution_status = 'cancelled'
        and visit.execution_cook_id = p_actor, false)
    then raise exception 'Occurrence not found or unavailable'; end if;
  elsif p_action in ('resolve', 'resolve_cancel') then
    if not p_admin then raise exception 'Admin authorization required'; end if;
  else raise exception 'Invalid execution action';
  end if;
  if p_action in ('cancel', 'raise_exception', 'resolve', 'resolve_cancel')
    and (p_reason is null or char_length(btrim(p_reason)) not between 1 and 500)
  then raise exception 'A reason is required'; end if;

  if visit.id is not null then
    if (p_action = 'arrive' and visit.arrived_at is not null)
      or (p_action = 'verify' and visit.verified_at is not null)
      or (p_action = 'start' and visit.started_at is not null)
      or (p_action = 'complete' and visit.completed_at is not null)
      or (p_action in ('cancel', 'resolve_cancel') and visit.execution_status = 'cancelled')
      or (p_action = 'raise_exception' and visit.execution_status = 'exception')
      or (p_action = 'resolve' and visit.execution_status <> 'exception' and exists (
        select 1 from public.booking_occurrence_execution_events event
        where event.visit_id = visit.id and event.previous_status = 'exception'
          and event.new_status = visit.execution_status and event.actor_id = p_actor
          and event.reason = btrim(p_reason)
      ))
    then return visit.execution_status; end if;
    if visit.execution_status is null then raise exception 'Visit requires admin review'; end if;
  elsif p_action not in ('arrive', 'cancel', 'raise_exception') then
    raise exception 'Visit has not been started';
  end if;
  if booking.status <> 'confirmed' or occurrence.status not in ('planned', 'scheduled') then
    raise exception 'Occurrence not found or unavailable';
  end if;
  if p_action in ('arrive', 'verify', 'start', 'complete')
    and occurrence.status <> 'scheduled' then raise exception 'Visit is not scheduled'; end if;
  if p_action = 'arrive' and occurrence.service_date <>
    (statement_timestamp() at time zone 'Asia/Kolkata')::date then
    raise exception 'Arrival is only available on the service date';
  end if;
  if p_action = 'start' and ((occurrence.service_date + occurrence.start_time)
    at time zone 'Asia/Kolkata') > statement_timestamp() then
    raise exception 'Service cannot start before its scheduled time';
  end if;
  if p_action = 'arrive' and visit.id is not null then
    raise exception 'Invalid visit transition';
  elsif p_action = 'verify' and visit.execution_status <> 'arrived' then
    raise exception 'Invalid visit transition';
  elsif p_action = 'start' and visit.execution_status <> 'verified' then
    raise exception 'Invalid visit transition';
  elsif p_action = 'complete' and visit.execution_status <> 'in_progress' then
    raise exception 'Invalid visit transition';
  elsif p_action = 'cancel' and visit.id is not null and visit.arrived_at is not null then
    raise exception 'Contact an admin to cancel an active visit';
  elsif p_action in ('resolve', 'resolve_cancel') and visit.execution_status <> 'exception' then
    raise exception 'Visit is not an exception';
  end if;
  if visit.id is not null and visit.execution_cook_id is not null
    and visit.execution_cook_id is distinct from occurrence.assigned_cook_id
    and p_action not in ('raise_exception', 'resolve_cancel') then
    raise exception 'Visit assignment changed; admin review is required';
  end if;

  previous_status := visit.execution_status;
  next_status := case p_action
    when 'arrive' then 'arrived'
    when 'verify' then 'verified'
    when 'start' then 'in_progress'
    when 'complete' then 'completed'
    when 'cancel' then 'cancelled'
    when 'raise_exception' then 'exception'
    when 'resolve' then coalesce(visit.exception_from_status, 'arrived')
    when 'resolve_cancel' then 'cancelled'
  end;
  if p_action = 'resolve' and (next_status not in ('arrived', 'verified', 'in_progress')
    or occurrence.assigned_cook_id is null
    or visit.execution_cook_id is distinct from occurrence.assigned_cook_id) then
    raise exception 'Exception cannot be resumed safely';
  end if;
  event_reason := coalesce(nullif(btrim(p_reason), ''), replace(p_action, '_', ' '));
  event_time := clock_timestamp();
  if visit.id is null then
    insert into public.booking_visits (
      occurrence_id, service_date, execution_status, execution_cook_id, arrived_at, arrived_by
    ) values (
      occurrence.id, occurrence.service_date, next_status, occurrence.assigned_cook_id,
      case when p_action = 'arrive' then event_time end,
      case when p_action = 'arrive' then p_actor end
    ) returning * into visit;
  else
    update public.booking_visits set
      execution_status = next_status,
      verified_at = case when p_action = 'verify' then event_time else verified_at end,
      verified_by = case when p_action = 'verify' then p_actor else verified_by end,
      started_at = case when p_action = 'start' then event_time else started_at end,
      started_by = case when p_action = 'start' then p_actor else started_by end,
      completed_at = case when p_action = 'complete' then event_time else completed_at end,
      completed_by_cook_id = case when p_action = 'complete' then p_actor else completed_by_cook_id end,
      exception_from_status = case when p_action = 'raise_exception' then previous_status
        when p_action in ('resolve', 'resolve_cancel') then null else exception_from_status end
    where id = visit.id returning * into visit;
  end if;
  insert into public.booking_occurrence_execution_events
    (occurrence_id, visit_id, previous_status, new_status, actor_id, reason)
  values (occurrence.id, visit.id, previous_status, next_status, p_actor, event_reason);

  if p_action in ('complete', 'cancel', 'resolve_cancel') then
    perform set_config('request.jwt.claim.sub', p_actor::text, true);
    perform set_config('rasoigo.occurrence_event_reason', event_reason, true);
    update public.booking_occurrences set
      status = case when p_action = 'complete' then 'completed' else 'cancelled' end,
      assigned_cook_id = case when p_action = 'complete' then assigned_cook_id else null end
    where id = occurrence.id;
    perform set_config('request.jwt.claim.sub', coalesce(saved_subject, ''), true);
    perform set_config('rasoigo.occurrence_event_reason', coalesce(saved_reason, ''), true);
  end if;
  return next_status;
end;
$$;
revoke all on function public.transition_occurrence_visit_internal(uuid, text, uuid, boolean, text)
  from public, anon, authenticated, service_role;

create function public.transition_occurrence_visit(p_occurrence_id uuid, p_action text, p_reason text default null)
returns text language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  return public.transition_occurrence_visit_internal(p_occurrence_id, p_action, auth.uid(), false, p_reason);
end;
$$;
revoke all on function public.transition_occurrence_visit(uuid, text, text)
  from public, anon, authenticated, service_role;
grant execute on function public.transition_occurrence_visit(uuid, text, text) to authenticated;

create function public.admin_transition_occurrence_visit(
  p_occurrence_id uuid, p_action text, p_actor uuid, p_reason text
)
returns text language plpgsql security definer set search_path = ''
as $$
begin
  if p_action not in ('raise_exception', 'resolve', 'resolve_cancel') then
    raise exception 'Invalid admin action';
  end if;
  return public.transition_occurrence_visit_internal(p_occurrence_id, p_action, p_actor, true, p_reason);
end;
$$;
revoke all on function public.admin_transition_occurrence_visit(uuid, text, uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.admin_transition_occurrence_visit(uuid, text, uuid, text) to service_role;

commit;
