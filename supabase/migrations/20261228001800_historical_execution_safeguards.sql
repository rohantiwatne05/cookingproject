begin;

create function public.lock_occurrence_parent()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  perform 1 from public.customer_bookings where id = new.booking_id for update;
  return new;
end;
$$;
revoke all on function public.lock_occurrence_parent() from public, anon, authenticated, service_role;
create trigger lock_occurrence_parent before insert on public.booking_occurrences
for each row execute function public.lock_occurrence_parent();

create or replace function public.guard_cross_model_visit_collision()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare parent_id uuid;
begin
  if new.booking_id is not null and new.occurrence_id is not null then return new; end if;
  if new.booking_id is not null then
    parent_id := new.booking_id;
  else
    select booking_id into parent_id from public.booking_occurrences where id = new.occurrence_id;
  end if;
  if parent_id is null then return new; end if;
  perform 1 from public.customer_bookings where id = parent_id for update;
  if new.booking_id is not null and exists (
    select 1 from public.booking_occurrences where booking_id = parent_id
  ) then
    if exists (select 1 from public.booking_occurrences
      where booking_id = parent_id and service_date = new.service_date) then
      raise exception 'An individual visit exists for this booking and date; contact support';
    end if;
    raise exception 'Individual visits exist for this booking; legacy execution is read-only';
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

create function public.guard_legacy_visit_codes()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare parent_id uuid;
begin
  select visit.booking_id into parent_id from public.booking_visits visit
    where visit.id = case when tg_op = 'DELETE' then old.visit_id else new.visit_id end;
  if parent_id is not null then
    perform 1 from public.customer_bookings where id = parent_id for update;
    if exists (select 1 from public.booking_occurrences where booking_id = parent_id) then
      raise exception 'Individual visits exist for this booking; legacy execution is read-only';
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function public.guard_legacy_visit_codes() from public, anon, authenticated, service_role;
create trigger guard_legacy_visit_codes before insert or update or delete on public.booking_visit_codes
for each row execute function public.guard_legacy_visit_codes();

create function public.cook_occurrence_backed_bookings()
returns table (booking_id uuid)
language sql stable security definer set search_path = ''
as $$
  select booking.id
  from public.customer_bookings booking
  where auth.uid() is not null
    and exists (select 1 from public.cook_profiles cook where cook.id = auth.uid() and cook.is_active)
    and (booking.cook_id = auth.uid() or exists (
      select 1 from public.booking_occurrence_assignments assignment
      where assignment.booking_id = booking.id and assignment.assigned_cook_id = auth.uid()
        and assignment.status = 'reassigned'
    ))
    and exists (select 1 from public.booking_occurrences occurrence where occurrence.booking_id = booking.id)
  order by booking.id;
$$;
revoke all on function public.cook_occurrence_backed_bookings() from public, anon, authenticated, service_role;
grant execute on function public.cook_occurrence_backed_bookings() to authenticated;

create function public.historical_visit_classification_summary()
returns table (classification text, total bigint)
language sql stable security definer set search_path = ''
as $$
  with classified as (
    select case
      when (v.booking_id is null and v.occurrence_id is null)
        or (v.booking_id is not null and b.id is null)
        or (v.occurrence_id is not null and (o.id is null or parent.id is null))
        then 'orphaned'
      when v.occurrence_id is not null and exists (
        select 1 from public.booking_visits other
        where other.occurrence_id = v.occurrence_id and other.id <> v.id
      ) then 'duplicate'
      when (v.booking_id is not null and v.occurrence_id is not null)
        or (v.occurrence_id is not null and v.service_date is distinct from o.service_date)
        or (v.booking_id is not null and exists (
          select 1 from public.booking_occurrences candidate
          where candidate.booking_id = v.booking_id and candidate.service_date = v.service_date
        ))
        or (v.occurrence_id is not null and exists (
          select 1 from public.booking_visits legacy
          where legacy.booking_id = o.booking_id and legacy.service_date = o.service_date
        ))
        then 'ambiguous'
      when v.occurrence_id is not null then 'safely_linked'
      when v.completed_at is not null then 'completed_unlinked'
      else 'ambiguous'
    end as category
    from public.booking_visits v
    left join public.customer_bookings b on b.id = v.booking_id
    left join public.booking_occurrences o on o.id = v.occurrence_id
    left join public.customer_bookings parent on parent.id = o.booking_id
  )
  select categories.category, count(classified.category)
  from (values ('safely_linked'), ('completed_unlinked'), ('ambiguous'),
    ('duplicate'), ('orphaned')) categories(category)
  left join classified on classified.category = categories.category
  group by categories.category order by categories.category;
$$;
revoke all on function public.historical_visit_classification_summary() from public, anon, authenticated, service_role;
grant execute on function public.historical_visit_classification_summary() to service_role;

commit;
