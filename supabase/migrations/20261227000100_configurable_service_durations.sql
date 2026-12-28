begin;

create table public.service_duration_options (
  minutes smallint primary key check (minutes in (90, 105, 120)),
  enabled boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);

insert into public.service_duration_options (minutes)
values (90), (105), (120);

alter table public.service_duration_options enable row level security;
revoke all on public.service_duration_options from public, anon, authenticated;
grant select on public.service_duration_options to authenticated, service_role;
grant update on public.service_duration_options to service_role;
create policy "Customers can view service duration options"
  on public.service_duration_options for select to authenticated using (true);

alter table public.customer_bookings
  add column optional_duration_selected boolean not null default false,
  add column service_duration_minutes integer generated always as (
    ceil(extract(epoch from (end_time - start_time)) / 60)::integer
  ) stored;

create function public.update_service_duration_options(
  p_enabled_minutes smallint[], p_updated_by uuid
)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if p_updated_by is null or p_enabled_minutes is null
    or array_position(p_enabled_minutes, null) is not null
    or not (p_enabled_minutes <@ array[90,105,120]::smallint[])
    or cardinality(p_enabled_minutes) <> (
      select count(distinct value) from unnest(p_enabled_minutes) as value
    )
  then
    raise exception 'Invalid service duration options';
  end if;
  update public.service_duration_options
  set enabled = minutes = any(p_enabled_minutes),
      updated_by = p_updated_by,
      updated_at = now()
  where minutes in (90, 105, 120);
end;
$$;
revoke all on function public.update_service_duration_options(smallint[], uuid)
  from public, anon, authenticated;
grant execute on function public.update_service_duration_options(smallint[], uuid)
  to service_role;

create function public.create_customer_booking_with_duration(
  p_address_id uuid,
  p_schedule_type text,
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
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  duration_minutes integer;
  calculated_end_time time;
  created_booking_id uuid;
  selected_items_snapshot jsonb;
  requires_non_veg boolean;
  effective_assignment_mode text := p_assignment_mode;
  effective_cook_id uuid := p_cook_id;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if p_party_size is null or p_party_size not between 1 and 8 then
    raise exception 'Choose a party size between 1 and 8';
  end if;
  if p_optional_duration_minutes is null then
    duration_minutes := case
      when p_party_size between 1 and 2 then 60
      when p_party_size between 3 and 4 then 90
      when p_party_size between 5 and 6 then 120
      else 150
    end;
  else
    perform 1 from public.service_duration_options
    where minutes = p_optional_duration_minutes and enabled
    for share;
    if not found then
      raise exception 'Selected service duration is not enabled';
    end if;
    duration_minutes := p_optional_duration_minutes;
  end if;
  calculated_end_time := p_start_time + make_interval(mins => duration_minutes);
  if p_start_time is null or calculated_end_time <= p_start_time then
    raise exception 'Booking duration cannot pass midnight';
  end if;
  if p_selected_dish_ids is null or p_selected_extra_ids is null then
    raise exception 'Menu selections must be arrays';
  end if;
  if cardinality(p_selected_dish_ids) <> (
      select count(distinct selected.item_id)::integer
      from unnest(p_selected_dish_ids) as selected(item_id)
    )
    or cardinality(p_selected_extra_ids) <> (
      select count(distinct selected.item_id)::integer
      from unnest(p_selected_extra_ids) as selected(item_id)
    )
  then
    raise exception 'Menu selections cannot contain duplicates';
  end if;

  select
    coalesce(jsonb_agg(selection.item order by selection.item_name, selection.item_kind), '[]'::jsonb),
    coalesce(bool_or(selection.dietary_type = 'non_vegetarian'), false)
  into selected_items_snapshot, requires_non_veg
  from (
    select dish.name as item_name, 'dish'::text as item_kind, dish.dietary_type,
      jsonb_build_object('kind', 'dish', 'id', dish.id, 'name', dish.name,
        'dietaryType', dish.dietary_type) as item
    from public.catalogue_dishes as dish
    where dish.id = any(p_selected_dish_ids) and dish.is_active
      and exists (
        select 1 from public.catalogue_meal_dishes as mapping
        join public.catalogue_subcategories as subcategory on subcategory.id = mapping.subcategory_id
        join public.catalogue_meals as meal on meal.id = subcategory.meal_id
        where mapping.dish_id = dish.id and mapping.is_active
          and subcategory.is_active and meal.is_active
      )
    union all
    select extra.name, 'extra'::text, null::text,
      jsonb_build_object('kind', 'extra', 'id', extra.id, 'name', extra.name)
    from public.catalogue_extras as extra
    join public.catalogue_meals as meal on meal.id = extra.meal_id
    where extra.id = any(p_selected_extra_ids) and extra.is_active and meal.is_active
  ) as selection;

  if jsonb_array_length(selected_items_snapshot)
    <> cardinality(p_selected_dish_ids) + cardinality(p_selected_extra_ids)
  then
    raise exception 'Some selected menu items are no longer available';
  end if;

  if requires_non_veg then
    if p_assignment_mode = 'choose' and not exists (
      select 1 from public.cook_profiles as cook
      where cook.id = p_cook_id and cook.is_active and cook.can_cook_non_veg
    ) then
      raise exception 'The selected cook cannot prepare non-vegetarian dishes';
    end if;
    if p_assignment_mode = 'auto' then
      select available.id into effective_cook_id
      from public.find_available_cooks_internal(
        p_address_id, null, p_schedule_type, p_service_date,
        p_subscription_start_date, p_weekdays, p_start_time, calculated_end_time, null
      ) as available
      join public.cook_profiles as cook on cook.id = available.id
      where cook.can_cook_non_veg
      order by (
        select count(*) from public.customer_bookings as existing
        where existing.cook_id = cook.id and existing.status = 'confirmed'
      ), cook.id
      for update of cook limit 1;
      if effective_cook_id is null then
        raise exception 'No non-vegetarian cook is available for the selected time';
      end if;
      effective_assignment_mode := 'choose';
    end if;
  end if;

  created_booking_id := public.create_customer_booking_with_subscription_start(
    p_address_id, null, p_schedule_type, p_service_date, p_subscription_start_date,
    p_weekdays, p_start_time, calculated_end_time, effective_assignment_mode, effective_cook_id
  );
  update public.customer_bookings
  set party_size = p_party_size, selected_items = selected_items_snapshot,
      optional_duration_selected = p_optional_duration_minutes is not null,
      assignment_mode = p_assignment_mode
  where id = created_booking_id;
  return created_booking_id;
end;
$$;
revoke all on function public.create_customer_booking_with_duration(
  uuid, text, date, date, smallint[], time, text, uuid, uuid[], uuid[], smallint, smallint
) from public, anon;
grant execute on function public.create_customer_booking_with_duration(
  uuid, text, date, date, smallint[], time, text, uuid, uuid[], uuid[], smallint, smallint
) to authenticated;

create or replace function public.create_customer_booking_with_menu_and_party_size(
  p_address_id uuid, p_schedule_type text, p_service_date date,
  p_subscription_start_date date, p_weekdays smallint[], p_start_time time,
  p_assignment_mode text, p_cook_id uuid, p_selected_dish_ids uuid[],
  p_selected_extra_ids uuid[], p_party_size smallint
)
returns uuid language sql security definer set search_path = ''
as $$
  select public.create_customer_booking_with_duration(
    p_address_id, p_schedule_type, p_service_date, p_subscription_start_date,
    p_weekdays, p_start_time, p_assignment_mode, p_cook_id,
    p_selected_dish_ids, p_selected_extra_ids, p_party_size, null
  );
$$;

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
language plpgsql security definer set search_path = ''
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
  select * into booking from public.customer_bookings
  where id = p_booking_id and customer_id = auth.uid() for update;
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

  duration_minutes := booking.service_duration_minutes;
  calculated_end_time := p_start_time + make_interval(mins => duration_minutes);
  if p_start_time is null or duration_minutes <= 0 or calculated_end_time <= p_start_time then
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
    perform 1 from public.cook_profiles where id = candidate_cook_id for update;
    if not exists (
      select 1 from public.find_available_cooks_internal(
        booking.address_id, null, p_schedule_type, p_service_date,
        p_subscription_start_date, p_weekdays, p_start_time,
        calculated_end_time, p_booking_id
      ) where id = candidate_cook_id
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
        select count(*) from public.customer_bookings as existing
        where existing.cook_id = cook.id
          and existing.status = 'confirmed' and existing.id <> p_booking_id
      ), cook.id
      for update of cook
    loop
      if exists (
        select 1 from public.find_available_cooks_internal(
          booking.address_id, null, p_schedule_type, p_service_date,
          p_subscription_start_date, p_weekdays, p_start_time,
          calculated_end_time, p_booking_id
        ) where id = candidate_cook_id
      ) then
        exit;
      end if;
      candidate_cook_id := null;
    end loop;
    if candidate_cook_id is null then
      raise exception 'No cook is available for the selected time';
    end if;
  end if;

  select display_name into candidate_cook_name
  from public.cook_profiles where id = candidate_cook_id;
  update public.customer_bookings
  set cook_id = candidate_cook_id, cook_name = candidate_cook_name,
      service_date = p_service_date, subscription_start_date = p_subscription_start_date,
      weekdays = p_weekdays, start_time = p_start_time, end_time = calculated_end_time,
      assignment_mode = stored_assignment_mode
  where id = booking.id;
  return booking.id;
end;
$$;

commit;
