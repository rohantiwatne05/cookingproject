begin;

create function public.list_assigned_cook_occurrences()
returns table (
  occurrence_id uuid, booking_id uuid, service_date date, start_time time,
  end_time time, party_size integer, selected_items jsonb, booking_created_at timestamptz,
  address_id uuid, address jsonb, destination jsonb
)
language sql stable security definer set search_path = ''
as $$
  select occurrence.id, booking.id, occurrence.service_date, occurrence.start_time,
    occurrence.end_time, booking.party_size::integer, booking.selected_items, booking.created_at,
    booking.address_id,
    jsonb_build_object(
      'id', address.id, 'label', address.label, 'address_line_1', address.address_line_1,
      'address_line_2', address.address_line_2, 'landmark', address.landmark,
      'city', address.city, 'state', address.state, 'postal_code', address.postal_code
    ),
    case when cook.is_active and destination.confirmed_at > statement_timestamp() - interval '720 hours'
      and destination.confirmed_at <= statement_timestamp()
      then jsonb_build_object('place_id', destination.place_id, 'confirmed_at', destination.confirmed_at)
      else null end
  from public.booking_occurrences occurrence
  join public.customer_bookings booking on booking.id = occurrence.booking_id
  join public.customer_addresses address on address.id = booking.address_id
  join public.cook_profiles cook on cook.id = occurrence.assigned_cook_id
  left join public.booking_destinations destination on destination.booking_id = booking.id
  where auth.uid() is not null and occurrence.assigned_cook_id = auth.uid()
    and occurrence.status = 'scheduled' and booking.status = 'confirmed'
  order by occurrence.service_date, occurrence.start_time, occurrence.id;
$$;
revoke all on function public.list_assigned_cook_occurrences() from public, anon, authenticated, service_role;
grant execute on function public.list_assigned_cook_occurrences() to authenticated;

commit;
