begin;

create function public.list_portal_occurrence_visits()
returns table (
  occurrence_id uuid, booking_id uuid, service_date date, start_time time,
  end_time time, duration_minutes integer, occurrence_status text,
  assigned_cook_id uuid, cook_name text, customer_name text, visit_id uuid, execution_status text,
  arrived_at timestamptz, verified_at timestamptz, started_at timestamptz,
  completed_at timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select occurrence.id, occurrence.booking_id, occurrence.service_date,
    occurrence.start_time, occurrence.end_time, occurrence.duration_minutes,
    occurrence.status, occurrence.assigned_cook_id, cook.display_name, customer.full_name,
    visit.id, visit.execution_status, visit.arrived_at, visit.verified_at,
    visit.started_at, visit.completed_at
  from public.booking_occurrences occurrence
  join public.customer_bookings booking on booking.id = occurrence.booking_id
  left join public.customer_profiles customer on customer.user_id = booking.customer_id
  left join public.cook_profiles cook on cook.id = occurrence.assigned_cook_id
  left join public.booking_visits visit on visit.occurrence_id = occurrence.id
  where auth.uid() is not null and
    (booking.customer_id = auth.uid() or
      (occurrence.assigned_cook_id = auth.uid() and cook.is_active))
  order by occurrence.service_date, occurrence.start_time, occurrence.id;
$$;
revoke all on function public.list_portal_occurrence_visits() from public, anon, authenticated, service_role;
grant execute on function public.list_portal_occurrence_visits() to authenticated;

commit;
