begin;

create table public.historical_visit_reconciliations (
  visit_id uuid primary key references public.booking_visits(id) on delete restrict,
  decision text not null check (decision in ('verified_unpaid', 'verified_paid')),
  evidence text not null check (char_length(btrim(evidence)) between 10 and 500),
  reviewed_by uuid not null references auth.users(id) on delete restrict,
  reviewed_at timestamptz not null default clock_timestamp()
);

alter table public.historical_visit_reconciliations enable row level security;
revoke all on public.historical_visit_reconciliations from public, anon, authenticated, service_role;
grant select on public.historical_visit_reconciliations to service_role;

create function public.reconcile_historical_visit(
  p_visit_id uuid, p_decision text, p_evidence text, p_attested boolean, p_admin_id uuid
)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  visit public.booking_visits%rowtype;
  cutoff timestamptz;
begin
  if p_visit_id is null or p_admin_id is null or p_attested is distinct from true
    or p_decision is null or p_decision not in ('verified_unpaid', 'verified_paid')
    or p_evidence is null or char_length(btrim(p_evidence)) not between 10 and 500 then
    raise exception 'An explicit decision, evidence and attestation are required';
  end if;
  select * into visit from public.booking_visits where id = p_visit_id for update;
  select linked_visits_from into strict cutoff from public.cook_payout_visit_policy;
  if not found or visit.started_at is null or visit.completed_at is null
    or visit.completed_at >= cutoff or visit.completed_at > statement_timestamp() then
    raise exception 'Visit is not eligible for historical reconciliation';
  end if;
  if exists (select 1 from public.cook_payout_visits where visit_id = p_visit_id)
    or exists (select 1 from public.historical_visit_reconciliations where visit_id = p_visit_id) then
    raise exception 'Visit has already been paid or reconciled';
  end if;
  insert into public.historical_visit_reconciliations
    (visit_id, decision, evidence, reviewed_by)
  values (p_visit_id, p_decision, btrim(p_evidence), p_admin_id);
end;
$$;
revoke all on function public.reconcile_historical_visit(uuid, text, text, boolean, uuid)
  from public, anon, authenticated;
grant execute on function public.reconcile_historical_visit(uuid, text, text, boolean, uuid)
  to service_role;

create function public.historical_visits_for_reconciliation()
returns table (visit_id uuid, booking_id uuid, cook_id uuid, service_date date)
language sql security definer set search_path = ''
as $$
  select visit.id, booking.id, coalesce(visit.completed_by_cook_id, booking.cook_id), visit.service_date
  from public.booking_visits as visit
  join public.customer_bookings as booking on booking.id = visit.booking_id
  cross join public.cook_payout_visit_policy as policy
  where visit.started_at is not null and visit.completed_at < policy.linked_visits_from
    and visit.completed_at <= statement_timestamp()
    and not exists (select 1 from public.cook_payout_visits as paid where paid.visit_id = visit.id)
    and not exists (select 1 from public.historical_visit_reconciliations as r where r.visit_id = visit.id)
  order by visit.service_date desc, visit.id;
$$;
revoke all on function public.historical_visits_for_reconciliation() from public, anon, authenticated;
grant execute on function public.historical_visits_for_reconciliation() to service_role;

create or replace function public.unpaid_cook_payout_visits()
returns table (visit_id uuid, booking_id uuid, cook_id uuid, service_date date)
language sql security definer set search_path = ''
as $$
  select visit.id, booking.id, coalesce(visit.completed_by_cook_id, booking.cook_id), visit.service_date
  from public.booking_visits as visit
  join public.customer_bookings as booking on booking.id = visit.booking_id
  cross join public.cook_payout_visit_policy as policy
  where visit.started_at is not null and visit.completed_at <= statement_timestamp()
    and (visit.completed_at >= policy.linked_visits_from or exists (
      select 1 from public.historical_visit_reconciliations as r
      where r.visit_id = visit.id and r.decision = 'verified_unpaid'
    ))
    and not exists (select 1 from public.cook_payout_visits as paid where paid.visit_id = visit.id)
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
    and visit.started_at is not null and visit.completed_at <= statement_timestamp()
    and (visit.completed_at >= policy.linked_visits_from or exists (
      select 1 from public.historical_visit_reconciliations as r
      where r.visit_id = visit.id and r.decision = 'verified_unpaid'
    ))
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
