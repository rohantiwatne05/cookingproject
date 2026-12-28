begin;

alter table public.booking_occurrences
  add constraint scheduled_occurrence_has_cook
  check (status = 'planned' or assigned_cook_id is not null) not valid;

alter table public.booking_occurrence_assignment_events
  add column previous_status text
    check (previous_status is null or previous_status in ('planned', 'scheduled', 'completed')),
  add column new_status text
    check (new_status is null or new_status in ('planned', 'scheduled', 'completed')),
  drop constraint booking_occurrence_assignment_events_check,
  add constraint occurrence_assignment_events_change_check
    check (
      previous_cook_id is distinct from assigned_cook_id
      or previous_status is distinct from new_status
    );

create function public.record_occurrence_assignment_event()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  previous_cook uuid;
  old_status text;
  actor uuid := auth.uid();
  event_reason text := current_setting('rasoigo.occurrence_event_reason', true);
begin
  if tg_op = 'INSERT' then
    if new.assigned_cook_id is null and new.status = 'planned' then
      return new;
    end if;
  else
    if new.assigned_cook_id is not distinct from old.assigned_cook_id
      and new.status is not distinct from old.status then
      return new;
    end if;
    previous_cook := old.assigned_cook_id;
    old_status := old.status;
  end if;

  if actor is null or event_reason is null
    or char_length(btrim(event_reason)) not between 1 and 500 then
    raise exception 'An actor and reason are required for an occurrence transition';
  end if;
  insert into public.booking_occurrence_assignment_events (
    occurrence_id, previous_cook_id, assigned_cook_id,
    previous_status, new_status, actor_id, reason
  ) values (
    new.id, previous_cook, new.assigned_cook_id,
    old_status, new.status, actor, btrim(event_reason)
  );
  return new;
end;
$$;
revoke all on function public.record_occurrence_assignment_event()
  from public, anon, authenticated, service_role;

create trigger record_occurrence_assignment_event
after insert or update of assigned_cook_id, status on public.booking_occurrences
for each row execute function public.record_occurrence_assignment_event();

commit;
