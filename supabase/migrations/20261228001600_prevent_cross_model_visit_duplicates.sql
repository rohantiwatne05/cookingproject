begin;

create function public.guard_cross_model_visit_collision()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  parent_id uuid;
begin
  if new.booking_id is not null and new.occurrence_id is not null then
    return new;
  end if;
  if new.booking_id is not null then
    parent_id := new.booking_id;
  else
    select booking_id into parent_id from public.booking_occurrences
    where id = new.occurrence_id;
  end if;
  if parent_id is null then return new; end if;
  perform 1 from public.customer_bookings where id = parent_id for update;
  if new.booking_id is not null and exists (
    select 1 from public.booking_occurrences
    where booking_id = parent_id and service_date = new.service_date
  ) then
    raise exception 'An individual visit exists for this booking and date; contact support';
  end if;
  if new.occurrence_id is not null and tg_op = 'INSERT' and exists (
    select 1 from public.booking_visits
    where booking_id = parent_id and service_date = new.service_date
  ) then
    raise exception 'A legacy visit exists for this booking and date; contact support';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_cross_model_visit_collision()
  from public, anon, authenticated, service_role;
create trigger guard_cross_model_visit_collision
before insert or update on public.booking_visits
for each row execute function public.guard_cross_model_visit_collision();

commit;
