begin;

create function public.occurrence_completion_is_valid(p_occurrence_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.booking_occurrences o
    join public.customer_bookings b on b.id = o.booking_id
    join public.booking_visits v on v.occurrence_id = o.id
    where o.id = p_occurrence_id and o.status = 'completed'
      and v.execution_status = 'completed'
      and v.execution_cook_id is not null
      and o.assigned_cook_id = v.execution_cook_id
      and v.completed_by_cook_id = v.execution_cook_id
      and v.arrived_by = v.execution_cook_id and v.started_by = v.execution_cook_id
      and v.verified_by = b.customer_id and v.verified_by <> v.execution_cook_id
      and v.arrived_at is not null and v.verified_at is not null
      and v.started_at is not null and v.completed_at is not null
      and v.arrived_at <= v.verified_at and v.verified_at <= v.started_at
      and v.started_at <= v.completed_at and v.completed_at <= statement_timestamp()
  );
$$;
revoke all on function public.occurrence_completion_is_valid(uuid)
  from public, anon, authenticated, service_role;

create function public.service_history_rows()
returns table (
  visit_id uuid, occurrence_id uuid, booking_id uuid, service_date date,
  scheduled_start time, scheduled_end time, started_at timestamptz,
  completed_at timestamptz, status text, cook_id uuid, cook_name text,
  customer_name text, selected_items jsonb, exception_resolved boolean,
  ambiguous_history boolean, sort_at timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select v.id, o.id, b.id, o.service_date, o.start_time, o.end_time,
    v.started_at, v.completed_at,
    case when (o.status = 'completed' or v.execution_status = 'completed')
      and not public.occurrence_completion_is_valid(o.id)
      then 'exception' else coalesce(v.execution_status, o.status) end,
    coalesce(v.execution_cook_id, o.assigned_cook_id, last_assignment.previous_cook_id),
    cook.display_name, customer.full_name, b.selected_items,
    exists (select 1 from public.booking_occurrence_execution_events e
      where e.occurrence_id = o.id and e.previous_status = 'exception'
        and e.new_status <> 'exception'),
    exists (select 1 from public.booking_visits legacy
      where legacy.booking_id = b.id and legacy.occurrence_id is null
        and legacy.service_date = o.service_date),
    coalesce(v.completed_at, v.arrived_at,
      (o.service_date + o.start_time) at time zone 'Asia/Kolkata')
  from public.booking_occurrences o
  join public.customer_bookings b on b.id = o.booking_id
  left join public.booking_visits v on v.occurrence_id = o.id
  left join lateral (
    select e.previous_cook_id from public.booking_occurrence_assignment_events e
    where e.occurrence_id = o.id order by e.id desc limit 1
  ) last_assignment on true
  left join public.cook_profiles cook on cook.id =
    coalesce(v.execution_cook_id, o.assigned_cook_id, last_assignment.previous_cook_id)
  left join public.customer_profiles customer on customer.user_id = b.customer_id
  where v.id is not null or o.status in ('completed', 'cancelled')
    or o.service_date <= (statement_timestamp() at time zone 'Asia/Kolkata')::date
  union all
  select v.id, null::uuid, b.id, v.service_date, null::time, null::time,
    v.started_at, v.completed_at, 'completed'::text,
    coalesce(v.completed_by_cook_id, b.cook_id),
    coalesce(cook.display_name, b.cook_name), customer.full_name, b.selected_items,
    false, exists (select 1 from public.booking_occurrences o
      where o.booking_id = b.id and o.service_date = v.service_date),
    v.completed_at
  from public.booking_visits v
  join public.customer_bookings b on b.id = v.booking_id
  left join public.cook_profiles cook on cook.id = coalesce(v.completed_by_cook_id, b.cook_id)
  left join public.customer_profiles customer on customer.user_id = b.customer_id
  where v.occurrence_id is null and v.completed_at is not null;
$$;
revoke all on function public.service_history_rows() from public, anon, authenticated, service_role;

create function public.my_service_history()
returns table (
  visit_id uuid, occurrence_id uuid, booking_id uuid, service_date date,
  scheduled_start time, scheduled_end time, started_at timestamptz,
  completed_at timestamptz, status text, cook_id uuid, cook_name text,
  customer_name text, selected_items jsonb, exception_resolved boolean,
  ambiguous_history boolean, sort_at timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select h.visit_id, h.occurrence_id, h.booking_id, h.service_date,
    h.scheduled_start, h.scheduled_end, h.started_at, h.completed_at, h.status,
    h.cook_id, h.cook_name, null::text, h.selected_items, h.exception_resolved,
    h.ambiguous_history, h.sort_at
  from public.service_history_rows() h
  where auth.uid() is not null and h.cook_id = auth.uid()
  order by h.sort_at desc, coalesce(h.occurrence_id, h.visit_id);
$$;
revoke all on function public.my_service_history() from public, anon, authenticated, service_role;
grant execute on function public.my_service_history() to authenticated;

create function public.admin_service_history()
returns table (
  visit_id uuid, occurrence_id uuid, booking_id uuid, service_date date,
  scheduled_start time, scheduled_end time, started_at timestamptz,
  completed_at timestamptz, status text, cook_id uuid, cook_name text,
  customer_name text, selected_items jsonb, exception_resolved boolean,
  ambiguous_history boolean, sort_at timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select * from public.service_history_rows() h
  order by h.sort_at desc, coalesce(h.occurrence_id, h.visit_id);
$$;
revoke all on function public.admin_service_history() from public, anon, authenticated, service_role;
grant execute on function public.admin_service_history() to service_role;

create function public.guard_occurrence_payout_link()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v public.booking_visits%rowtype;
begin
  select * into v from public.booking_visits where id = new.visit_id for update;
  if v.booking_id is not null then
    perform 1 from public.customer_bookings where id = v.booking_id for update;
  end if;
  if v.occurrence_id is not null then
    raise exception 'Occurrence payouts require an approved immutable compensation policy';
  end if;
  if exists (select 1 from public.booking_occurrences o
    where o.booking_id = v.booking_id and o.service_date = v.service_date) then
    raise exception 'Legacy visit overlaps individual-visit history; admin review is required';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_occurrence_payout_link() from public, anon, authenticated, service_role;
create trigger guard_occurrence_payout_link before insert or update on public.cook_payout_visits
for each row execute function public.guard_occurrence_payout_link();

create function public.guard_occurrence_historical_payout_review()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v public.booking_visits%rowtype;
begin
  select * into v from public.booking_visits where id = new.visit_id for update;
  if v.booking_id is not null then
    perform 1 from public.customer_bookings where id = v.booking_id for update;
  end if;
  if v.occurrence_id is not null or exists (
    select 1 from public.booking_occurrences o
    where o.booking_id = v.booking_id and o.service_date = v.service_date
  ) then
    raise exception 'Individual-visit history requires separate admin review';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_occurrence_historical_payout_review()
  from public, anon, authenticated, service_role;
create trigger guard_occurrence_historical_payout_review
before insert or update on public.historical_visit_reconciliations
for each row execute function public.guard_occurrence_historical_payout_review();

create or replace function public.unpaid_cook_payout_visits()
returns table (visit_id uuid, booking_id uuid, cook_id uuid, service_date date)
language sql security definer set search_path = ''
as $$
  select visit.id, booking.id, coalesce(visit.completed_by_cook_id, booking.cook_id), visit.service_date
  from public.booking_visits visit
  join public.customer_bookings booking on booking.id = visit.booking_id
  cross join public.cook_payout_visit_policy policy
  where visit.occurrence_id is null and visit.started_at is not null
    and visit.completed_at <= statement_timestamp()
    and (visit.completed_at >= policy.linked_visits_from or exists (
      select 1 from public.historical_visit_reconciliations r
      where r.visit_id = visit.id and r.decision = 'verified_unpaid'
    ))
    and not exists (select 1 from public.cook_payout_visits paid where paid.visit_id = visit.id)
    and not exists (select 1 from public.booking_occurrences o
      where o.booking_id = booking.id and o.service_date = visit.service_date)
  order by visit.service_date desc, visit.id;
$$;

create or replace function public.historical_visits_for_reconciliation()
returns table (visit_id uuid, booking_id uuid, cook_id uuid, service_date date)
language sql security definer set search_path = ''
as $$
  select visit.id, booking.id, coalesce(visit.completed_by_cook_id, booking.cook_id), visit.service_date
  from public.booking_visits visit
  join public.customer_bookings booking on booking.id = visit.booking_id
  cross join public.cook_payout_visit_policy policy
  where visit.occurrence_id is null and visit.started_at is not null
    and visit.completed_at < policy.linked_visits_from and visit.completed_at <= statement_timestamp()
    and not exists (select 1 from public.cook_payout_visits paid where paid.visit_id = visit.id)
    and not exists (select 1 from public.historical_visit_reconciliations r where r.visit_id = visit.id)
    and not exists (select 1 from public.booking_occurrences o
      where o.booking_id = booking.id and o.service_date = visit.service_date)
  order by visit.service_date desc, visit.id;
$$;

create function public.admin_occurrence_payout_review()
returns table (
  occurrence_id uuid, visit_id uuid, booking_id uuid, service_date date,
  cook_id uuid, execution_status text, payout_id uuid, review_state text
)
language sql stable security definer set search_path = ''
as $$
  select o.id, v.id, b.id, o.service_date, v.execution_cook_id,
    coalesce(v.execution_status, o.status), payout.id,
    case
      when payout.id is not null and (
        not public.occurrence_completion_is_valid(o.id)
        or payout.cook_id is distinct from v.execution_cook_id
        or exists (select 1 from public.booking_visits legacy
          where legacy.booking_id = b.id and legacy.occurrence_id is null
            and legacy.service_date = o.service_date)
      ) then 'inconsistent_payout'
      when payout.id is not null then 'paid'
      when exists (select 1 from public.booking_visits legacy
        where legacy.booking_id = b.id and legacy.occurrence_id is null
          and legacy.service_date = o.service_date) then 'ambiguous_legacy'
      when v.execution_status = 'completed'
        and not public.occurrence_completion_is_valid(o.id) then 'inconsistent_completion'
      when v.execution_status = 'completed' and quote.booking_id is null then 'blocked_missing_quote'
      when v.execution_status = 'completed' and (
        quote.customer_id is distinct from b.customer_id
        or quote.service_duration_minutes <> o.duration_minutes
        or (quote.frequency = 'one_time') <> (b.schedule_type = 'one_time')
        or (quote.frequency <> 'one_time' and b.recurrence_frequency is distinct from 'monthly')
        or (select count(*) from public.booking_occurrences booked
          where booked.booking_id = b.id and booked.status <> 'cancelled') > quote.visit_count
      ) then 'blocked_quote_mismatch'
      when v.execution_status = 'completed' then 'blocked_compensation_policy'
      when o.status = 'completed' then 'inconsistent_completion'
      when o.status = 'cancelled' or v.execution_status = 'cancelled' then 'cancelled'
      else 'pending'
    end
  from public.booking_occurrences o
  join public.customer_bookings b on b.id = o.booking_id
  left join public.booking_visits v on v.occurrence_id = o.id
  left join public.booking_quotes quote on quote.booking_id = b.id
  left join public.cook_payout_visits link on link.visit_id = v.id
  left join public.cook_payouts payout on payout.id = link.payout_id
  order by o.service_date desc, o.start_time desc, o.id;
$$;
revoke all on function public.admin_occurrence_payout_review() from public, anon, authenticated, service_role;
grant execute on function public.admin_occurrence_payout_review() to service_role;

create function public.my_occurrence_earnings_review()
returns table (
  occurrence_id uuid, booking_id uuid, service_date date,
  execution_status text, payout_id uuid, review_state text
)
language sql stable security definer set search_path = ''
as $$
  select r.occurrence_id, r.booking_id, r.service_date, r.execution_status,
    r.payout_id, r.review_state
  from public.admin_occurrence_payout_review() r
  where auth.uid() is not null and r.cook_id = auth.uid();
$$;
revoke all on function public.my_occurrence_earnings_review() from public, anon, authenticated, service_role;
grant execute on function public.my_occurrence_earnings_review() to authenticated;

create function public.admin_occurrence_payout_reconciliation()
returns table (classification text, total bigint)
language sql stable security definer set search_path = ''
as $$
  with review as (select * from public.admin_occurrence_payout_review()),
  counts as (
    select 'completed_without_earnings'::text as category, count(*)::bigint as amount
      from review where review_state in
        ('blocked_missing_quote', 'blocked_quote_mismatch', 'blocked_compensation_policy')
    union all
    select 'inconsistent_payout', count(*) from review where review_state = 'inconsistent_payout'
    union all
    select 'wrong_cook', count(*)
      from review r join public.cook_payouts p on p.id = r.payout_id
      where p.cook_id is distinct from r.cook_id
    union all
    select 'legacy_occurrence_overlap', count(*) from review
      where exists (select 1 from public.booking_visits legacy
        where legacy.booking_id = review.booking_id and legacy.occurrence_id is null
          and legacy.service_date = review.service_date)
    union all
    select 'duplicate_payout_references', count(*) from (
      select visit_id from public.cook_payout_visits group by visit_id having count(*) > 1
    ) duplicate
    union all
    select 'paid_reported_unpaid', count(*) from review r
      join public.unpaid_cook_payout_visits() unpaid on unpaid.visit_id = r.visit_id
      where r.payout_id is not null
    union all
    select 'payout_without_visit_link', count(*) from public.cook_payouts payout
      where not exists (select 1 from public.cook_payout_visits link where link.payout_id = payout.id)
  )
  select category, amount from counts order by category;
$$;
revoke all on function public.admin_occurrence_payout_reconciliation() from public, anon, authenticated, service_role;
grant execute on function public.admin_occurrence_payout_reconciliation() to service_role;

commit;
