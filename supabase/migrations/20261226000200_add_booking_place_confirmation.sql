begin;

create table public.booking_destinations (
  booking_id uuid primary key references public.customer_bookings(id) on delete cascade,
  place_id text not null check (char_length(btrim(place_id)) between 1 and 255),
  confirmed_at timestamptz not null default statement_timestamp()
);
alter table public.booking_destinations enable row level security;
grant select on public.booking_destinations to authenticated;

create policy "Customers can view their booking destinations"
  on public.booking_destinations for select to authenticated
  using (exists (
    select 1 from public.customer_bookings booking
    where booking.id = booking_destinations.booking_id
      and booking.customer_id = (select auth.uid())
  ));
create policy "Assigned active cooks can view current destinations"
  on public.booking_destinations for select to authenticated
  using (
    confirmed_at > statement_timestamp() - interval '720 hours'
    and confirmed_at <= statement_timestamp()
    and exists (
      select 1 from public.customer_bookings booking
      join public.cook_profiles cook on cook.id = booking.cook_id
      where booking.id = booking_destinations.booking_id
        and booking.cook_id = (select auth.uid())
        and booking.status = 'confirmed'
        and cook.is_active
    )
  );

create function public.confirm_customer_booking_place(
  p_booking_id uuid,
  p_place_id text,
  p_expected_address text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  booking_address_id uuid;
  actual_address text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if p_place_id is null or char_length(btrim(p_place_id)) not between 1 and 255
    or p_place_id <> btrim(p_place_id) then
    raise exception 'Invalid place';
  end if;

  select address_id into booking_address_id from public.customer_bookings
  where id = p_booking_id and customer_id = auth.uid() and status = 'confirmed';
  if not found then
    raise exception 'Booking not found or unavailable';
  end if;

  select concat_ws(', ', address_line_1, nullif(address_line_2, ''),
    case when nullif(landmark, '') is not null then 'near ' || landmark end,
    city, state, postal_code)
  into actual_address
  from public.customer_addresses
  where id = booking_address_id and user_id = auth.uid()
  for update;
  if not found or actual_address is distinct from p_expected_address then
    raise exception 'Address changed; refresh and try again';
  end if;

  perform 1 from public.customer_bookings
  where id = p_booking_id and customer_id = auth.uid() and status = 'confirmed'
    and address_id = booking_address_id
  for update;
  if not found then
    raise exception 'Booking not found or unavailable';
  end if;
  insert into public.booking_destinations (booking_id, place_id, confirmed_at)
  values (p_booking_id, p_place_id, statement_timestamp())
  on conflict (booking_id) do update
  set place_id = excluded.place_id, confirmed_at = excluded.confirmed_at;
end;
$$;
revoke all on function public.confirm_customer_booking_place(uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.confirm_customer_booking_place(uuid, text, text)
  to authenticated;

create function public.invalidate_booking_places_after_address_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if row(old.address_line_1, old.address_line_2, old.landmark, old.city,
         old.state, old.postal_code)
    is distinct from
    row(new.address_line_1, new.address_line_2, new.landmark, new.city,
        new.state, new.postal_code) then
    delete from public.booking_destinations destination
    using public.customer_bookings booking
    where destination.booking_id = booking.id
      and booking.address_id = new.id and booking.status = 'confirmed';
  end if;
  return new;
end;
$$;
revoke all on function public.invalidate_booking_places_after_address_change()
  from public, anon, authenticated;
create trigger invalidate_booking_places_after_address_change
  after update of address_line_1, address_line_2, landmark, city, state, postal_code
  on public.customer_addresses
  for each row execute function public.invalidate_booking_places_after_address_change();
commit;
