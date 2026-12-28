begin;

create table public.compensation_policy_versions (
  version text primary key,
  effective_at timestamptz not null unique,
  cook_basis_points integer not null check (cook_basis_points between 0 and 10000),
  platform_basis_points integer not null check (platform_basis_points between 0 and 10000),
  created_by text not null,
  created_at timestamptz not null default clock_timestamp(),
  check (cook_basis_points + platform_basis_points = 10000)
);

insert into public.compensation_policy_versions
  (version, effective_at, cook_basis_points, platform_basis_points, created_by)
values ('1.0', clock_timestamp(), 7000, 3000, session_user);

create table public.occurrence_compensation_acceptances (
  id uuid primary key default gen_random_uuid(),
  occurrence_id uuid not null references public.booking_occurrences(id) on delete restrict,
  assignment_event_id bigint not null unique references public.booking_occurrence_assignment_events(id) on delete restrict,
  cook_id uuid not null references public.cook_profiles(id) on delete restrict,
  policy_version text not null references public.compensation_policy_versions(version) on delete restrict,
  cook_basis_points integer not null check (cook_basis_points between 0 and 10000),
  platform_basis_points integer not null check (platform_basis_points between 0 and 10000),
  accepted_at timestamptz not null default clock_timestamp(),
  check (cook_basis_points + platform_basis_points = 10000),
  unique (id, occurrence_id, cook_id)
);

create table public.occurrence_earnings_ledger (
  id uuid primary key default gen_random_uuid(),
  occurrence_id uuid not null unique references public.booking_occurrences(id) on delete restrict,
  acceptance_id uuid not null,
  cook_id uuid not null,
  entry_type text not null check (entry_type in ('completed_service', 'customer_cancellation')),
  policy_version text not null references public.compensation_policy_versions(version) on delete restrict,
  cook_basis_points integer not null,
  platform_basis_points integer not null,
  eligible_service_value_paise bigint check (eligible_service_value_paise >= 0),
  collected_paise bigint check (collected_paise >= 0),
  discount_subsidy_paise bigint check (discount_subsidy_paise >= 0),
  accrued_paise bigint not null default 0 check (accrued_paise = 0),
  payable_paise bigint not null default 0 check (payable_paise = 0),
  financial_source_reference text,
  review_status text not null default 'blocked_financial_source'
    check (review_status = 'blocked_financial_source'),
  created_at timestamptz not null default clock_timestamp(),
  foreign key (acceptance_id, occurrence_id, cook_id)
    references public.occurrence_compensation_acceptances(id, occurrence_id, cook_id) on delete restrict,
  check (cook_basis_points + platform_basis_points = 10000)
);

alter table public.compensation_policy_versions enable row level security;
alter table public.occurrence_compensation_acceptances enable row level security;
alter table public.occurrence_earnings_ledger enable row level security;
revoke all on public.compensation_policy_versions, public.occurrence_compensation_acceptances,
  public.occurrence_earnings_ledger from public, anon, authenticated, service_role;
grant select on public.compensation_policy_versions, public.occurrence_compensation_acceptances,
  public.occurrence_earnings_ledger to service_role;

create trigger compensation_policy_immutable before update or delete
on public.compensation_policy_versions for each row
execute function public.reject_occurrence_assignment_event_changes();
create trigger occurrence_acceptance_immutable before update or delete
on public.occurrence_compensation_acceptances for each row
execute function public.reject_occurrence_assignment_event_changes();
create trigger occurrence_earnings_immutable before update or delete
on public.occurrence_earnings_ledger for each row
execute function public.reject_occurrence_assignment_event_changes();

create function public.calculate_partial_occurrence_compensation(
  p_service_value_paise bigint, p_discount_paise bigint,
  p_collected_paise bigint, p_cook_basis_points integer
)
returns table (subsidy_paise bigint, recognised_service_paise bigint,
  uncollected_paise bigint, cook_paise bigint, platform_paise bigint)
language plpgsql immutable set search_path = ''
as $$
declare
  customer_due bigint;
  subsidy bigint;
  recognised bigint;
  cook_amount bigint;
begin
  if p_service_value_paise is null or p_service_value_paise <= 0
    or p_discount_paise is null or p_discount_paise < 0
    or p_discount_paise >= p_service_value_paise
    or p_collected_paise is null or p_collected_paise < 0
    or p_collected_paise > p_service_value_paise - p_discount_paise
    or p_cook_basis_points is null or p_cook_basis_points not between 0 and 10000
  then raise exception 'Invalid financial inputs'; end if;
  customer_due := p_service_value_paise - p_discount_paise;
  subsidy := round(p_discount_paise::numeric * p_collected_paise / customer_due)::bigint;
  recognised := p_collected_paise + subsidy;
  cook_amount := round(recognised::numeric * p_cook_basis_points / 10000)::bigint;
  return query select subsidy, recognised, customer_due - p_collected_paise,
    cook_amount, recognised - cook_amount;
end;
$$;
revoke all on function public.calculate_partial_occurrence_compensation(bigint, bigint, bigint, integer)
  from public, anon, authenticated, service_role;

create function public.allocate_package_visit_paise(p_total_paise bigint, p_visit_count integer, p_visit_number integer)
returns bigint language plpgsql immutable set search_path = ''
as $$
begin
  if p_total_paise is null or p_total_paise < 0 or p_visit_count is null or p_visit_count not in (26, 52)
    or p_visit_number is null or p_visit_number not between 1 and p_visit_count
  then raise exception 'Invalid package allocation'; end if;
  if p_visit_number = p_visit_count then
    return p_total_paise - (p_total_paise / p_visit_count) * (p_visit_count - 1);
  end if;
  return p_total_paise / p_visit_count;
end;
$$;
revoke all on function public.allocate_package_visit_paise(bigint, integer, integer)
  from public, anon, authenticated, service_role;

create function public.accept_occurrence_assignment(p_occurrence_id uuid, p_policy_version text)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  parent_id uuid;
  occurrence public.booking_occurrences%rowtype;
  assignment public.booking_occurrence_assignment_events%rowtype;
  policy public.compensation_policy_versions%rowtype;
  existing public.occurrence_compensation_acceptances%rowtype;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select booking_id into parent_id from public.booking_occurrences where id = p_occurrence_id;
  if not found then raise exception 'Occurrence not found or unavailable'; end if;
  perform 1 from public.customer_bookings where id = parent_id and status = 'confirmed' for update;
  if not found then raise exception 'Occurrence not found or unavailable'; end if;
  select * into occurrence from public.booking_occurrences
    where id = p_occurrence_id and booking_id = parent_id for update;
  if not found or occurrence.status <> 'scheduled'
    or occurrence.assigned_cook_id is distinct from auth.uid()
    or not exists (select 1 from public.cook_profiles where id = auth.uid() and is_active)
  then raise exception 'Occurrence not found or unavailable'; end if;
  select * into assignment from public.booking_occurrence_assignment_events
    where occurrence_id = occurrence.id
      and previous_cook_id is distinct from assigned_cook_id
    order by id desc limit 1;
  if not found or assignment.assigned_cook_id is distinct from auth.uid() then
    raise exception 'Assignment history requires admin review';
  end if;
  select * into existing from public.occurrence_compensation_acceptances
    where assignment_event_id = assignment.id;
  if found then return existing.policy_version; end if;
  if exists (select 1 from public.booking_visits
    where occurrence_id = occurrence.id and arrived_at is not null) then
    raise exception 'An active visit requires admin review';
  end if;
  lock table public.compensation_policy_versions in share mode;
  select * into policy from public.compensation_policy_versions
    where effective_at <= clock_timestamp() order by effective_at desc limit 1;
  if not found or policy.version is distinct from p_policy_version then
    raise exception 'Compensation terms changed; refresh and review them';
  end if;
  insert into public.occurrence_compensation_acceptances
    (occurrence_id, assignment_event_id, cook_id, policy_version, cook_basis_points, platform_basis_points)
  values (occurrence.id, assignment.id, auth.uid(), policy.version,
    policy.cook_basis_points, policy.platform_basis_points);
  return policy.version;
end;
$$;
revoke all on function public.accept_occurrence_assignment(uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.accept_occurrence_assignment(uuid, text) to authenticated;

create function public.record_blocked_occurrence_earning()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  acceptance public.occurrence_compensation_acceptances%rowtype;
  visit public.booking_visits%rowtype;
  entry_kind text;
begin
  if new.status = old.status or new.status not in ('completed', 'cancelled') then return new; end if;
  select * into visit from public.booking_visits where occurrence_id = new.id;
  if not found then return new; end if;
  if new.status = 'completed' and public.occurrence_completion_is_valid(new.id) then
    entry_kind := 'completed_service';
  elsif new.status = 'cancelled' and visit.verified_at is not null
    and exists (
      select 1 from public.booking_occurrence_execution_events e
      join public.customer_bookings b on b.id = new.booking_id
      where e.visit_id = visit.id and e.new_status = 'cancelled'
        and e.actor_id = b.customer_id and e.previous_status in ('verified', 'in_progress')
        and visit.verified_by = b.customer_id
    ) then
    entry_kind := 'customer_cancellation';
  else
    return new;
  end if;
  select a.* into acceptance
  from public.occurrence_compensation_acceptances a
  join public.booking_occurrence_assignment_events e on e.id = a.assignment_event_id
  where a.occurrence_id = new.id and a.cook_id = visit.execution_cook_id
    and e.id = (
      select last_assignment.id from public.booking_occurrence_assignment_events last_assignment
      where last_assignment.occurrence_id = new.id
        and last_assignment.previous_cook_id is distinct from last_assignment.assigned_cook_id
      order by last_assignment.id desc limit 1
    );
  if not found then return new; end if;
  insert into public.occurrence_earnings_ledger
    (occurrence_id, acceptance_id, cook_id, entry_type, policy_version, cook_basis_points, platform_basis_points)
  values (new.id, acceptance.id, acceptance.cook_id, entry_kind, acceptance.policy_version,
    acceptance.cook_basis_points, acceptance.platform_basis_points)
  on conflict (occurrence_id) do nothing;
  return new;
end;
$$;
revoke all on function public.record_blocked_occurrence_earning()
  from public, anon, authenticated, service_role;
create trigger occurrence_earning_after_status
after update of status on public.booking_occurrences
for each row execute function public.record_blocked_occurrence_earning();

create or replace function public.transition_occurrence_visit(p_occurrence_id uuid, p_action text, p_reason text default null)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  parent_id uuid;
  occurrence public.booking_occurrences%rowtype;
  visit public.booking_visits%rowtype;
  customer_id uuid;
  saved_subject text := current_setting('request.jwt.claim.sub', true);
  saved_reason text := current_setting('rasoigo.occurrence_event_reason', true);
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_action not in ('arrive', 'cancel') then
    return public.transition_occurrence_visit_internal(p_occurrence_id, p_action, auth.uid(), false, p_reason);
  end if;
  select booking_id into parent_id from public.booking_occurrences where id = p_occurrence_id;
  if not found then raise exception 'Occurrence not found or unavailable'; end if;
  select b.customer_id into customer_id from public.customer_bookings b where b.id = parent_id for update;
  select * into occurrence from public.booking_occurrences where id = p_occurrence_id for update;
  select * into visit from public.booking_visits where occurrence_id = p_occurrence_id for update;
  if p_action = 'arrive' and visit.id is null then
    if not exists (
      select 1 from public.occurrence_compensation_acceptances a
      where a.occurrence_id = occurrence.id and a.cook_id = auth.uid()
        and a.assignment_event_id = (
          select e.id from public.booking_occurrence_assignment_events e
          where e.occurrence_id = occurrence.id and e.previous_cook_id is distinct from e.assigned_cook_id
          order by e.id desc limit 1
        )
    ) then raise exception 'Accept the assignment before marking arrival'; end if;
  end if;
  if p_action = 'cancel' and visit.id is not null and visit.arrived_at is not null
    and visit.execution_status in ('arrived', 'verified', 'in_progress') then
    if customer_id is distinct from auth.uid() then
      raise exception 'Occurrence not found or unavailable';
    end if;
    if p_reason is null or char_length(btrim(p_reason)) not between 1 and 500 then
      raise exception 'A reason is required';
    end if;
    if visit.verified_at is null then
      return public.transition_occurrence_visit_internal(p_occurrence_id, 'raise_exception', auth.uid(), false,
        'Customer requested cancellation; arrival not confirmed: ' || left(btrim(p_reason), 440));
    end if;
    if visit.verified_by is distinct from customer_id or visit.completed_at is not null
      or occurrence.status <> 'scheduled' then raise exception 'Visit requires admin review'; end if;
    update public.booking_visits set execution_status = 'cancelled' where id = visit.id;
    insert into public.booking_occurrence_execution_events
      (occurrence_id, visit_id, previous_status, new_status, actor_id, reason)
    values (occurrence.id, visit.id, visit.execution_status, 'cancelled', auth.uid(), btrim(p_reason));
    perform set_config('request.jwt.claim.sub', auth.uid()::text, true);
    perform set_config('rasoigo.occurrence_event_reason', btrim(p_reason), true);
    update public.booking_occurrences set status = 'cancelled', assigned_cook_id = null
      where id = occurrence.id;
    perform set_config('request.jwt.claim.sub', coalesce(saved_subject, ''), true);
    perform set_config('rasoigo.occurrence_event_reason', coalesce(saved_reason, ''), true);
    return 'cancelled';
  end if;
  return public.transition_occurrence_visit_internal(p_occurrence_id, p_action, auth.uid(), false, p_reason);
end;
$$;

drop function public.list_portal_occurrence_visits();
create function public.list_portal_occurrence_visits()
returns table (
  occurrence_id uuid, booking_id uuid, service_date date, start_time time,
  end_time time, duration_minutes integer, occurrence_status text,
  assigned_cook_id uuid, cook_name text, customer_name text, visit_id uuid, execution_status text,
  arrived_at timestamptz, verified_at timestamptz, started_at timestamptz,
  completed_at timestamptz, assignment_accepted boolean, offered_policy_version text,
  offered_cook_basis_points integer
)
language sql stable security definer set search_path = ''
as $$
  select o.id, o.booking_id, o.service_date, o.start_time, o.end_time, o.duration_minutes,
    o.status, o.assigned_cook_id, cook.display_name, customer.full_name,
    visit.id, visit.execution_status, visit.arrived_at, visit.verified_at,
    visit.started_at, visit.completed_at,
    exists (select 1 from public.occurrence_compensation_acceptances a
      where a.occurrence_id = o.id and a.assignment_event_id = (
        select e.id from public.booking_occurrence_assignment_events e
        where e.occurrence_id = o.id and e.previous_cook_id is distinct from e.assigned_cook_id
        order by e.id desc limit 1)),
    policy.version, policy.cook_basis_points
  from public.booking_occurrences o
  join public.customer_bookings booking on booking.id = o.booking_id
  left join public.customer_profiles customer on customer.user_id = booking.customer_id
  left join public.cook_profiles cook on cook.id = o.assigned_cook_id
  left join public.booking_visits visit on visit.occurrence_id = o.id
  left join lateral (select * from public.compensation_policy_versions
    where effective_at <= statement_timestamp() order by effective_at desc limit 1) policy on true
  where auth.uid() is not null and
    (booking.customer_id = auth.uid() or (o.assigned_cook_id = auth.uid() and cook.is_active))
  order by o.service_date, o.start_time, o.id;
$$;
revoke all on function public.list_portal_occurrence_visits() from public, anon, authenticated, service_role;
grant execute on function public.list_portal_occurrence_visits() to authenticated;

commit;
