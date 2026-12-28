begin;

create or replace function public.occurrence_completion_is_valid(p_occurrence_id uuid)
returns boolean language sql volatile security definer set search_path = ''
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
      and v.started_at <= v.completed_at and v.completed_at <= clock_timestamp()
  );
$$;

commit;
