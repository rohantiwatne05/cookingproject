begin;

create table public.booking_quotes (
  booking_id uuid primary key references public.customer_bookings(id) on delete restrict,
  customer_id uuid not null references auth.users(id) on delete restrict,
  request_id uuid not null,
  request_details jsonb not null,
  currency text not null check (currency = 'INR'),
  frequency text not null check (frequency in ('one_time', 'monthly_once', 'monthly_twice')),
  selected_items jsonb not null check (jsonb_typeof(selected_items) = 'array'),
  service_duration_minutes integer not null check (service_duration_minutes > 0),
  pricing_key text not null,
  pricing_updated_at timestamptz not null,
  base_price integer not null check (base_price > 0),
  per_visit_price integer not null check (per_visit_price > 0),
  visit_count integer not null check (visit_count in (1, 26, 52)),
  charges jsonb not null default '[]'::jsonb check (jsonb_typeof(charges) = 'array'),
  total integer not null,
  created_at timestamptz not null default clock_timestamp(),
  confirmed_at timestamptz not null default clock_timestamp(),
  unique (customer_id, request_id),
  check (per_visit_price = round(base_price::numeric * service_duration_minutes / 60)),
  check (total = per_visit_price * visit_count)
);

alter table public.booking_quotes enable row level security;
revoke all on public.booking_quotes from public, anon, authenticated;
grant select on public.booking_quotes to authenticated;
create policy "Customers can view their booking quotes" on public.booking_quotes
  for select to authenticated using (customer_id = (select auth.uid()));

create function public.reject_booking_quote_changes()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'Confirmed booking quotes are immutable';
end;
$$;
create trigger booking_quotes_immutable before update or delete on public.booking_quotes
  for each row execute function public.reject_booking_quote_changes();

create function public.calculate_booking_quote(p_frequency text, p_duration_minutes integer)
returns table (
  pricing_key text, pricing_updated_at timestamptz, base_price integer,
  per_visit_price integer, visit_count integer, total integer
)
language plpgsql security definer set search_path = '' as $$
declare
  selected_key text;
  selected_count integer;
  setting public.platform_settings%rowtype;
  calculated_price integer;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  selected_key := case p_frequency
    when 'one_time' then 'service_price_one_time_60_minutes'
    when 'monthly_once' then 'service_price_monthly_60_minutes'
    when 'monthly_twice' then 'service_price_monthly_60_minutes'
    else null end;
  selected_count := case p_frequency
    when 'one_time' then 1 when 'monthly_once' then 26 when 'monthly_twice' then 52
    else null end;
  if selected_key is null or p_duration_minutes is null or p_duration_minutes not between 1 and 150 then
    raise exception 'Invalid quote frequency or duration';
  end if;
  select * into setting from public.platform_settings where key = selected_key;
  if not found or setting.numeric_value < 1 or setting.numeric_value > 1000000
    or setting.numeric_value <> trunc(setting.numeric_value) then
    raise exception 'Service price is not configured';
  end if;
  calculated_price := round(setting.numeric_value * p_duration_minutes / 60)::integer;
  return query select selected_key, setting.updated_at, setting.numeric_value::integer,
    calculated_price, selected_count, calculated_price * selected_count;
end;
$$;
revoke all on function public.calculate_booking_quote(text, integer) from public, anon;
grant execute on function public.calculate_booking_quote(text, integer) to authenticated;

create function public.create_one_time_booking_with_quote(
  p_request_id uuid, p_address_id uuid, p_service_date date, p_start_time time,
  p_assignment_mode text, p_cook_id uuid, p_selected_dish_ids uuid[],
  p_selected_extra_ids uuid[], p_party_size smallint, p_optional_duration_minutes smallint,
  p_expected_base_price integer, p_expected_total integer
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  request_details jsonb;
  existing public.booking_quotes%rowtype;
  quote record;
  booking public.customer_bookings%rowtype;
  duration_minutes integer;
  new_booking_id uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_request_id is null then raise exception 'Booking request ID is required'; end if;
  if p_selected_dish_ids is null or cardinality(p_selected_dish_ids) = 0 then
    raise exception 'Choose at least one dish';
  end if;
  request_details := jsonb_build_object(
    'address', p_address_id, 'date', p_service_date, 'time', p_start_time,
    'assignment', p_assignment_mode, 'cook', p_cook_id, 'dishes', p_selected_dish_ids,
    'extras', p_selected_extra_ids, 'party', p_party_size, 'duration', p_optional_duration_minutes,
    'base', p_expected_base_price, 'total', p_expected_total
  );
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(auth.uid()::text || ':' || p_request_id::text, 0)
  );
  select * into existing from public.booking_quotes
    where customer_id = auth.uid() and request_id = p_request_id;
  if found then
    if existing.request_details is distinct from request_details then
      raise exception 'Booking request ID was already used for different details';
    end if;
    return existing.booking_id;
  end if;
  if p_party_size is null or p_party_size not between 1 and 8 then
    raise exception 'Choose a party size between 1 and 8';
  end if;
  duration_minutes := coalesce(p_optional_duration_minutes,
    case when p_party_size <= 2 then 60 when p_party_size <= 4 then 90
      when p_party_size <= 6 then 120 else 150 end);
  perform 1 from public.platform_settings
    where key = 'service_price_one_time_60_minutes' for share;
  select * into quote from public.calculate_booking_quote('one_time', duration_minutes);
  if p_expected_base_price is distinct from quote.base_price
    or p_expected_total is distinct from quote.total then
    raise exception 'Service price changed; review the new quote';
  end if;
  new_booking_id := public.create_customer_booking_with_duration(
    p_address_id, 'one_time', p_service_date, null, null, p_start_time,
    p_assignment_mode, p_cook_id, p_selected_dish_ids, p_selected_extra_ids,
    p_party_size, p_optional_duration_minutes
  );
  select * into strict booking from public.customer_bookings where id = new_booking_id;
  if booking.service_duration_minutes <> duration_minutes then
    raise exception 'Booking duration does not match quote';
  end if;
  insert into public.booking_quotes (
    booking_id, customer_id, request_id, request_details, currency, frequency,
    selected_items, service_duration_minutes, pricing_key, pricing_updated_at,
    base_price, per_visit_price, visit_count, total
  )
  select new_booking_id, auth.uid(), p_request_id, request_details, 'INR', 'one_time',
    coalesce(jsonb_agg(item || jsonb_build_object('quantity', 1)), '[]'::jsonb),
    duration_minutes, quote.pricing_key, quote.pricing_updated_at, quote.base_price,
    quote.per_visit_price, quote.visit_count, quote.total
  from jsonb_array_elements(booking.selected_items) as items(item);
  return new_booking_id;
end;
$$;
revoke all on function public.create_one_time_booking_with_quote(
  uuid, uuid, date, time, text, uuid, uuid[], uuid[], smallint, smallint, integer, integer
) from public, anon;
grant execute on function public.create_one_time_booking_with_quote(
  uuid, uuid, date, time, text, uuid, uuid[], uuid[], smallint, smallint, integer, integer
) to authenticated;

commit;
