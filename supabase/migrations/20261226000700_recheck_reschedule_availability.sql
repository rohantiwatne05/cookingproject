begin;

create or replace function public.reschedule_customer_booking(
  p_booking_id uuid,
  p_schedule_type text,
  p_service_date date,
  p_subscription_start_date date,
  p_weekdays smallint[],
  p_start_time time,
  p_assignment_mode text,
  p_cook_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  booking public.customer_bookings%rowtype;
  duration_minutes integer;
  calculated_end_time time;
  candidate_cook_id uuid;
  candidate_cook_name text;
  stored_assignment_mode text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select *
  into booking
  from public.customer_bookings
  where id = p_booking_id
    and customer_id = auth.uid()
  for update;

  if not found or booking.status <> 'confirmed' then
    raise exception 'Booking not found or no longer active';
  end if;
  if not public.customer_booking_change_window_open(
    booking.schedule_type, booking.service_date,
    booking.subscription_start_date, booking.weekdays, booking.start_time
  ) then
    raise exception 'Changes are only allowed until 2 hours before the next visit';
  end if;
  if p_schedule_type is distinct from booking.schedule_type then
    raise exception 'Keep the existing booking type when rescheduling';
  end if;

  duration_minutes := case
    when booking.party_size between 1 and 2 then 60
    when booking.party_size between 3 and 4 then 90
    when booking.party_size between 5 and 6 then 120
    when booking.party_size between 7 and 8 then 150
    else ceil(extract(epoch from (booking.end_time - booking.start_time)) / 60)::integer
  end;
  calculated_end_time := p_start_time + make_interval(mins => duration_minutes);
  if duration_minutes <= 0 or calculated_end_time <= p_start_time then
    raise exception 'Booking duration cannot pass midnight';
  end if;
  if p_assignment_mode is null
    or p_assignment_mode not in ('keep', 'choose', 'auto')
    or (p_assignment_mode = 'choose' and p_cook_id is null)
    or (p_assignment_mode <> 'choose' and p_cook_id is not null)
  then
    raise exception 'Choose how the cook should be assigned';
  end if;

  if p_assignment_mode = 'keep' then
    candidate_cook_id := booking.cook_id;
    stored_assignment_mode := booking.assignment_mode;
  elsif p_assignment_mode = 'choose' then
    candidate_cook_id := p_cook_id;
    stored_assignment_mode := 'choose';
  else
    stored_assignment_mode := 'auto';
  end if;

  if p_assignment_mode in ('keep', 'choose') then
    perform 1
    from public.cook_profiles
    where id = candidate_cook_id
    for update;
    if not exists (
      select 1
      from public.find_available_cooks_internal(
        booking.address_id, null, p_schedule_type, p_service_date,
        p_subscription_start_date, p_weekdays, p_start_time,
        calculated_end_time, p_booking_id
      )
      where id = candidate_cook_id
    ) then
      raise exception 'The selected cook is no longer available';
    end if;
  else
    candidate_cook_id := null;
    for candidate_cook_id in
      select cook.id
      from public.cook_profiles as cook
      join public.find_available_cooks_internal(
        booking.address_id, null, p_schedule_type, p_service_date,
        p_subscription_start_date, p_weekdays, p_start_time,
        calculated_end_time, p_booking_id
      ) as available on available.id = cook.id
      order by (
        select count(*)
        from public.customer_bookings as existing
        where existing.cook_id = cook.id
          and existing.status = 'confirmed'
          and existing.id <> p_booking_id
      ), cook.id
      for update of cook
    loop
      if exists (
        select 1
        from public.find_available_cooks_internal(
          booking.address_id, null, p_schedule_type, p_service_date,
          p_subscription_start_date, p_weekdays, p_start_time,
          calculated_end_time, p_booking_id
        )
        where id = candidate_cook_id
      ) then
        exit;
      end if;
      candidate_cook_id := null;
    end loop;
    if candidate_cook_id is null then
      raise exception 'No cook is available for the selected time';
    end if;
  end if;

  select display_name
  into candidate_cook_name
  from public.cook_profiles
  where id = candidate_cook_id;

  update public.customer_bookings
  set
    cook_id = candidate_cook_id,
    cook_name = candidate_cook_name,
    service_date = p_service_date,
    subscription_start_date = p_subscription_start_date,
    weekdays = p_weekdays,
    start_time = p_start_time,
    end_time = calculated_end_time,
    assignment_mode = stored_assignment_mode
  where id = booking.id;

  return booking.id;
end;
$$;

commit;
