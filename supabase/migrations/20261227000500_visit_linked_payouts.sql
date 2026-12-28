begin;

create table public.cook_payout_visit_policy (
  id boolean primary key default true check (id),
  linked_visits_from timestamptz not null default clock_timestamp()
);
insert into public.cook_payout_visit_policy (id) values (true);

create table public.cook_payout_visits (
  payout_id uuid not null references public.cook_payouts(id) on delete restrict,
  visit_id uuid not null references public.booking_visits(id) on delete restrict,
  primary key (payout_id, visit_id),
  unique (visit_id)
);

alter table public.cook_payout_visit_policy enable row level security;
alter table public.cook_payout_visits enable row level security;
revoke all on public.cook_payout_visit_policy, public.cook_payout_visits
  from public, anon, authenticated, service_role;
grant select on public.cook_payout_visit_policy, public.cook_payout_visits to service_role;
revoke insert on public.cook_payouts from service_role;

create function public.unpaid_cook_payout_visits()
returns table (visit_id uuid, booking_id uuid, cook_id uuid, service_date date)
language sql security definer set search_path = ''
as $$
  select visit.id, booking.id, booking.cook_id, visit.service_date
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
revoke all on function public.unpaid_cook_payout_visits() from public, anon, authenticated;
grant execute on function public.unpaid_cook_payout_visits() to service_role;

create function public.record_cook_payout_for_visits(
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
  then
    raise exception 'Invalid payout details';
  end if;

  perform visit.id
  from public.booking_visits as visit
  join public.customer_bookings as booking on booking.id = visit.booking_id
  cross join public.cook_payout_visit_policy as policy
  where visit.id = any(p_visit_ids) and booking.cook_id = p_cook_id
    and visit.started_at is not null
    and visit.completed_at >= policy.linked_visits_from
    and visit.completed_at <= statement_timestamp()
    and not exists (
      select 1 from public.cook_payout_visits as paid where paid.visit_id = visit.id
    )
  order by visit.id
  for update of visit;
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
revoke all on function public.record_cook_payout_for_visits(uuid, numeric, text, text, uuid, uuid[])
  from public, anon, authenticated;
grant execute on function public.record_cook_payout_for_visits(uuid, numeric, text, text, uuid, uuid[])
  to service_role;

commit;
