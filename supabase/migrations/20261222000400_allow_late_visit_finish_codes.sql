begin;

create function public.get_started_visit_finish_code(p_visit_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  visit_record public.booking_visits%rowtype;
  finish_code text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select visit.*
  into visit_record
  from public.booking_visits as visit
  join public.customer_bookings as booking on booking.id = visit.booking_id
  where visit.id = p_visit_id
    and booking.customer_id = auth.uid()
    and booking.status = 'confirmed'
    and visit.started_at is not null
    and visit.completed_at is null
  for update of visit;

  if not found then
    raise exception 'Started visit not found or unavailable';
  end if;

  if visit_record.end_code_attempts >= 5 then
    update public.booking_visit_codes as codes
    set end_otp = public.generate_booking_visit_otp()
    where codes.visit_id = visit_record.id
    returning codes.end_otp into finish_code;

    if not found then
      raise exception 'Finish code unavailable';
    end if;

    update public.booking_visits as visit
    set end_code_attempts = 0
    where visit.id = visit_record.id;
  else
    select codes.end_otp into finish_code
    from public.booking_visit_codes as codes
    where codes.visit_id = visit_record.id;
  end if;

  if finish_code is null then
    raise exception 'Finish code unavailable';
  end if;

  return finish_code;
end;
$$;

revoke all on function public.get_started_visit_finish_code(uuid)
  from public, anon, authenticated;
grant execute on function public.get_started_visit_finish_code(uuid)
  to authenticated;

commit;
