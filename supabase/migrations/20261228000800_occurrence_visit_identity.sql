begin;

alter table public.booking_occurrences
  add constraint booking_occurrences_id_date_key unique (id, service_date);

alter table public.booking_visits
  alter column booking_id drop not null,
  add column occurrence_id uuid,
  add constraint booking_visits_identity_check check (
    (booking_id is not null and occurrence_id is null)
    or (booking_id is null and occurrence_id is not null)
  ),
  add constraint booking_visits_occurrence_id_key unique (occurrence_id),
  add constraint booking_visits_occurrence_date_fkey
    foreign key (occurrence_id, service_date)
    references public.booking_occurrences (id, service_date)
    on update cascade on delete restrict;

comment on column public.booking_visits.booking_id is
  'Legacy identity: populated only for booking/date visits. Occurrence visits reach their booking through occurrence_id.';
comment on column public.booking_visits.occurrence_id is
  'Occurrence identity: populated only for occurrence visits. Application writes remain disabled until matching and lifecycle integration are complete.';

create function public.guard_occurrence_visit_identity()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.occurrence_id is distinct from old.occurrence_id then
    raise exception 'Visit identity cannot be changed';
  end if;
  if (current_user in ('service_role', 'authenticated', 'anon')
      or current_setting('role', true) in ('service_role', 'authenticated', 'anon'))
    and ((tg_op <> 'DELETE' and new.occurrence_id is not null)
      or (tg_op <> 'INSERT' and old.occurrence_id is not null))
  then
    raise exception using errcode = '42501',
      message = 'Occurrence visit writes are not enabled';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;
revoke all on function public.guard_occurrence_visit_identity()
  from public, anon, authenticated, service_role;
create trigger guard_occurrence_visit_identity
before insert or update or delete on public.booking_visits
for each row execute function public.guard_occurrence_visit_identity();

commit;
