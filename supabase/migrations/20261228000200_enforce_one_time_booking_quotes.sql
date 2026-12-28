begin;

revoke insert, update, delete, truncate, references, trigger
  on public.customer_bookings from public, anon, authenticated;
revoke insert, update, delete, truncate, references, trigger
  on public.platform_settings from public, anon, authenticated;
revoke all on function public.create_customer_booking_with_duration(
  uuid, text, date, date, smallint[], time, text, uuid, uuid[], uuid[], smallint, smallint
) from public, anon, authenticated, service_role;
revoke all on function public.create_customer_booking_with_subscription_start(
  uuid, text, text, date, date, smallint[], time, time, text, uuid
) from public, anon, authenticated, service_role;
revoke all on function public.create_customer_booking(
  uuid, text, text, date, smallint[], time, time, text, uuid
) from public, anon, authenticated, service_role;
revoke all on function public.create_customer_booking_with_menu(
  uuid, text, text, date, smallint[], time, time, text, uuid, uuid[], uuid[]
) from public, anon, authenticated, service_role;
revoke all on function public.create_customer_booking_with_menu_and_party_size(
  uuid, text, date, date, smallint[], time, text, uuid, uuid[], uuid[], smallint
) from public, anon, authenticated, service_role;
revoke all on function public.create_customer_booking_with_menu_and_party_size(
  uuid, text, date, smallint[], time, text, uuid, uuid[], uuid[], smallint
) from public, anon, authenticated, service_role;
revoke insert, update, delete, truncate, references, trigger
  on public.booking_quotes from service_role;

create function public.create_recurring_booking_with_duration(
  p_address_id uuid,
  p_service_date date,
  p_subscription_start_date date,
  p_weekdays smallint[],
  p_start_time time,
  p_assignment_mode text,
  p_cook_id uuid,
  p_selected_dish_ids uuid[],
  p_selected_extra_ids uuid[],
  p_party_size smallint,
  p_optional_duration_minutes smallint
)
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  return public.create_customer_booking_with_duration(
    p_address_id, 'recurring', p_service_date, p_subscription_start_date,
    p_weekdays, p_start_time, p_assignment_mode, p_cook_id, p_selected_dish_ids,
    p_selected_extra_ids, p_party_size, p_optional_duration_minutes
  );
end;
$$;
revoke all on function public.create_recurring_booking_with_duration(
  uuid, date, date, smallint[], time, text, uuid, uuid[], uuid[], smallint, smallint
) from public, anon;
grant execute on function public.create_recurring_booking_with_duration(
  uuid, date, date, smallint[], time, text, uuid, uuid[], uuid[], smallint, smallint
) to authenticated;

create function public.require_one_time_booking_quote()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.schedule_type = 'one_time' then
    return null;
  end if;
  if exists (
    select 1 from public.customer_bookings as booking
    where booking.id = new.id and booking.schedule_type = 'one_time'
      and not exists (
        select 1 from public.booking_quotes as quote
        where quote.booking_id = booking.id
          and quote.customer_id = booking.customer_id
          and quote.frequency = 'one_time'
          and quote.service_duration_minutes = booking.service_duration_minutes
          and quote.visit_count = 1
          and exists (
            select 1 from jsonb_array_elements(quote.selected_items) as items(item)
            where item ->> 'kind' = 'dish' and item ->> 'quantity' = '1'
          )
      )
    )
  then
    raise exception 'One-time bookings require a confirmed quote';
  end if;
  return null;
end;
$$;
revoke all on function public.require_one_time_booking_quote()
  from public, anon, authenticated, service_role;
create constraint trigger one_time_booking_requires_quote
  after insert or update on public.customer_bookings
  deferrable initially deferred for each row
  execute function public.require_one_time_booking_quote();

commit;
