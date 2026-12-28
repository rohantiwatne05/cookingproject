begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(32);

select public.sync_food_catalogue(
  $catalogue$
  {
    "catalogue_name": "Booking menu test fixture",
    "version": "test",
    "dietary_types": ["vegetarian", "egg", "non_vegetarian"],
    "meals": [
      {
        "id": "breakfast",
        "name": "Breakfast",
        "subcategories": [
          {
            "name": "Test dishes",
            "items": [
              {
                "name": "Menu Test Dish",
                "dietary_type": "vegetarian",
                "item_type": "dish"
              }
            ]
          }
        ],
        "accompaniments_and_beverages": ["Menu Test Extra"]
      },
      {
        "id": "lunch",
        "name": "Lunch",
        "subcategories": [],
        "accompaniments_and_beverages": []
      },
      {
        "id": "dinner",
        "name": "Dinner",
        "subcategories": [],
        "accompaniments_and_beverages": []
      },
      {
        "id": "high_tea",
        "name": "High Tea",
        "subcategories": [],
        "accompaniments_and_beverages": []
      }
    ]
  }
  $catalogue$::jsonb
);

insert into auth.users (id, email, raw_user_meta_data)
values (
  'f3000000-0000-4000-8000-000000000001',
  'booking-menu-test@example.test',
  '{"account_type":"customer","full_name":"Menu Test Customer"}'::jsonb
);

insert into public.customer_addresses (
  id,
  user_id,
  label,
  address_line_1,
  city,
  state,
  postal_code
)
values (
  'f3000000-0000-4000-8000-000000000002',
  'f3000000-0000-4000-8000-000000000001',
  'Home',
  '1 Test Street',
  'Pune',
  'Maharashtra',
  '411001'
);

insert into public.cook_profiles (
  id,
  display_name,
  supported_cuisines,
  service_postal_codes,
  available_weekdays,
  available_from,
  available_to,
  evening_available_from,
  evening_available_to,
  is_active
)
values (
  'f3000000-0000-4000-8000-000000000003',
  'Menu Test Cook',
  array['North Indian'],
  array['411001'],
  array[1, 2, 3, 4, 5, 6, 7]::smallint[],
  '08:00',
  '12:00',
  '16:00',
  '20:00',
  true
);

insert into public.cook_profiles (
  id,
  display_name,
  supported_cuisines,
  service_postal_codes,
  available_weekdays,
  available_from,
  available_to,
  evening_available_from,
  evening_available_to,
  is_active
)
values (
  'f3000000-0000-4000-8000-000000000004',
  'Cuisine-Free Test Cook',
  array['Maharashtrian'],
  array['411001'],
  array[1, 2, 3, 4, 5, 6, 7]::smallint[],
  '08:00',
  '12:00',
  '16:00',
  '20:00',
  true
);

insert into public.cook_documents (cook_id, kind, object_path, status)
select cook_id, kind, cook_id::text || '/' || kind, 'approved'
from unnest(array[
  'f3000000-0000-4000-8000-000000000003'::uuid,
  'f3000000-0000-4000-8000-000000000004'::uuid
]) as cook_id
cross join unnest(array['identity','address','police','photo']) as kind;

update public.cook_profiles
set is_active = false
where service_postal_codes @> array['411001']
  and id not in (
    'f3000000-0000-4000-8000-000000000003',
    'f3000000-0000-4000-8000-000000000004'
  );

select ok(
  not public.is_booking_service_area_ready('411001'),
  'A PIN with fewer than 11 active cooks is not ready for bookings'
);

insert into public.cook_profiles (
  display_name,
  supported_cuisines,
  can_cook_non_veg,
  service_postal_codes,
  available_weekdays,
  available_from,
  available_to,
  evening_available_from,
  evening_available_to,
  is_active
)
select
  'Threshold Test Cook ' || cook_number,
  array['Maharashtrian'],
  cook_number <= 3,
  array['411001'],
  array[1, 2, 3, 4, 5, 6, 7]::smallint[],
  '08:00',
  '12:00',
  '16:00',
  '20:00',
  true
from generate_series(1, 9) as cook_number;

insert into public.service_areas (id, name, city, state, postal_codes, is_active)
values ('f3000000-0000-4000-8000-000000000005', 'Menu Test Locality',
  'Pune', 'Maharashtra', array['411001'], true);
update public.customer_addresses
set service_area_id = 'f3000000-0000-4000-8000-000000000005'
where id = 'f3000000-0000-4000-8000-000000000002';
insert into public.cook_service_areas (cook_id, service_area_id)
select id, 'f3000000-0000-4000-8000-000000000005'
from public.cook_profiles where is_active and service_postal_codes @> array['411001'];
update public.cook_profiles
set primary_service_area_id = 'f3000000-0000-4000-8000-000000000005'
where is_active and service_postal_codes @> array['411001'];

select ok(
  public.is_booking_service_area_ready('411001'),
  'A PIN with 11 active cooks including 3 non-veg cooks is ready'
);

select set_config(
  'request.jwt.claim.sub',
  'f3000000-0000-4000-8000-000000000001',
  true
);
select set_config(
  'request.jwt.claim.role',
  'authenticated',
  true
);
select set_config(
  'request.jwt.claims',
  '{"sub":"f3000000-0000-4000-8000-000000000001","role":"authenticated"}',
  true
);

select ok(
  (
    select
      count(*) filter (
        where available.id in (
          'f3000000-0000-4000-8000-000000000003',
          'f3000000-0000-4000-8000-000000000004'
        )
      ) = 2
    from public.find_available_cooks(
      'f3000000-0000-4000-8000-000000000002',
      null,
      'one_time',
      current_date + 7,
      null,
      null,
      '09:00',
      '11:00'
    ) as available
  ),
  'a missing cuisine preference matches cooks across cuisines'
);

create temporary table created_menu_booking as
select public.create_customer_booking_with_menu_and_party_size(
  'f3000000-0000-4000-8000-000000000002',
  'one_time',
  current_date + 7,
  null,
  null,
  '09:00',
  'choose',
  'f3000000-0000-4000-8000-000000000003',
  array[(select id from public.catalogue_dishes where normalized_name = 'menu test dish')],
  array[(select id from public.catalogue_extras where normalized_name = 'menu test extra')],
  4::smallint
) as id;

create temporary table created_any_cuisine_booking as
select public.create_customer_booking_with_menu_and_party_size(
  'f3000000-0000-4000-8000-000000000002',
  'one_time',
  current_date + 7,
  null,
  null,
  '09:00',
  'choose',
  'f3000000-0000-4000-8000-000000000004',
  array[]::uuid[],
  array[]::uuid[],
  4::smallint
) as id;

select ok(
  not has_function_privilege(
    'anon',
    'public.create_customer_booking_with_menu_and_party_size(uuid,text,date,smallint[],time,text,uuid,uuid[],uuid[],smallint)',
    'EXECUTE'
  ),
  'anonymous users cannot create bookings with a party size'
);
select ok(
  not has_function_privilege(
    'anon',
    'public.create_customer_booking_with_menu(uuid,text,text,date,smallint[],time,time,text,uuid,uuid[],uuid[])',
    'EXECUTE'
  ),
  'anonymous users cannot create bookings with menu selections'
);
select ok(
  (select id is not null from created_menu_booking),
  'the booking is created through the menu-aware function'
);
select ok(
  (select id is not null from created_any_cuisine_booking),
  'a booking is created without a cuisine preference'
);
select ok(
  (
    select booking.cuisine is null
    from public.customer_bookings as booking
    where booking.id = (select id from created_any_cuisine_booking)
  ),
  'a booking without a cuisine preference stores no cuisine'
);
select ok(
  (
    select booking.party_size = 4 and booking.end_time = time '10:30'
    from public.customer_bookings as booking
    where booking.id = (select id from created_any_cuisine_booking)
  ),
  'party size is stored and determines the booking duration'
);
select throws_ok(
  $$
    select public.create_customer_booking_with_menu_and_party_size(
      'f3000000-0000-4000-8000-000000000002',
      'one_time',
      current_date + 7,
      null,
      null,
      '09:00',
      'choose',
      'f3000000-0000-4000-8000-000000000004',
      array[]::uuid[],
      array[]::uuid[],
      9::smallint
    )
  $$,
  'Choose a party size between 1 and 8',
  'party sizes outside the supported range are rejected'
);
select is(
  (
    select jsonb_array_length(booking.selected_items)
    from public.customer_bookings as booking
    where booking.id = (select id from created_menu_booking)
  ),
  2,
  'selected dishes and extras are saved on the booking'
);
select is(
  (
    select selected.item ->> 'name'
    from public.customer_bookings as booking
    cross join lateral jsonb_array_elements(booking.selected_items) as selected(item)
    where booking.id = (select id from created_menu_booking)
      and selected.item ->> 'kind' = 'dish'
  ),
  'Menu Test Dish',
  'dish names are snapshotted with the booking'
);
select is(
  (
    select selected.item ->> 'dietaryType'
    from public.customer_bookings as booking
    cross join lateral jsonb_array_elements(booking.selected_items) as selected(item)
    where booking.id = (select id from created_menu_booking)
      and selected.item ->> 'kind' = 'dish'
  ),
  'vegetarian',
  'dish dietary information is included in the snapshot'
);

update public.catalogue_dishes
set is_active = false
where normalized_name = 'menu test dish';

select is(
  (
    select selected.item ->> 'name'
    from public.customer_bookings as booking
    cross join lateral jsonb_array_elements(booking.selected_items) as selected(item)
    where booking.id = (select id from created_menu_booking)
      and selected.item ->> 'kind' = 'dish'
  ),
  'Menu Test Dish',
  'booking snapshots remain readable when a dish is deactivated'
);
select throws_ok(
  $$
    select public.create_customer_booking_with_menu_and_party_size(
      'f3000000-0000-4000-8000-000000000002',
      'one_time',
      current_date + 7,
      null,
      null,
      '09:00',
      'choose',
      'f3000000-0000-4000-8000-000000000003',
      array[(select id from public.catalogue_dishes where normalized_name = 'menu test dish')],
      array[]::uuid[],
      4::smallint
    )
  $$,
  'Some selected menu items are no longer available',
  'inactive dishes cannot be added to new bookings'
);
select throws_ok(
  $$
    select public.create_customer_booking_with_menu_and_party_size(
      'f3000000-0000-4000-8000-000000000002',
      'one_time',
      current_date + 7,
      null,
      null,
      '09:00',
      'choose',
      'f3000000-0000-4000-8000-000000000003',
      array[]::uuid[],
      array[
        (select id from public.catalogue_extras where normalized_name = 'menu test extra'),
        (select id from public.catalogue_extras where normalized_name = 'menu test extra')
      ],
      4::smallint
    )
  $$,
  'Menu selections cannot contain duplicates',
  'duplicate menu selections are rejected'
);

select is(
  (
    select count(*)::integer
    from public.find_available_cooks_for_reschedule(
      (select id from created_any_cuisine_booking),
      'f3000000-0000-4000-8000-000000000002',
      null,
      'one_time',
      current_date + 14,
      null,
      null,
      '10:00',
      '11:30'
    ) as available
    where available.id = 'f3000000-0000-4000-8000-000000000004'
  ),
  1,
  'Reschedule availability does not conflict with the booking being moved'
);

select public.reschedule_customer_booking(
  (select id from created_any_cuisine_booking),
  'one_time',
  current_date + 14,
  null,
  null,
  '10:00',
  'keep',
  null
);

select ok(
  (
    select service_date = current_date + 14
      and start_time = time '10:00'
      and end_time = time '11:30'
      and cook_id = 'f3000000-0000-4000-8000-000000000004'
    from public.customer_bookings
    where id = (select id from created_any_cuisine_booking)
  ),
  'Rescheduling updates the time and keeps the current cook when available'
);

select public.reschedule_customer_booking(
  (select id from created_any_cuisine_booking),
  'one_time',
  current_date + 15,
  null,
  null,
  '10:00',
  'choose',
  'f3000000-0000-4000-8000-000000000003'
);

select is(
  (
    select cook_id
    from public.customer_bookings
    where id = (select id from created_any_cuisine_booking)
  ),
  'f3000000-0000-4000-8000-000000000003'::uuid,
  'Customers can select another cook available at the new time'
);

select public.reschedule_customer_booking(
  (select id from created_any_cuisine_booking),
  'one_time',
  current_date + 16,
  null,
  null,
  '10:00',
  'auto',
  null
);

select ok(
  (
    select cook_id is not null
    from public.customer_bookings
    where id = (select id from created_any_cuisine_booking)
  ),
  'Automatic rescheduling assigns an available cook'
);

select public.cancel_customer_booking(
  (select id from created_any_cuisine_booking)
);

select is(
  (
    select status
    from public.customer_bookings
    where id = (select id from created_any_cuisine_booking)
  ),
  'cancelled',
  'Cancellation retains the booking record with cancelled status'
);

do $$
declare
  local_now timestamp := now() at time zone 'Asia/Kolkata';
  near_term_start timestamp;
begin
  if local_now::time < time '22:30' then
    near_term_start := local_now + interval '1 hour';
  else
    near_term_start := local_now::date + time '23:00';
  end if;

  insert into public.customer_bookings (
    id,
    customer_id,
    address_id,
    cook_id,
    cook_name,
    cuisine,
    schedule_type,
    service_date,
    start_time,
    end_time,
    assignment_mode
  )
  values (
    'f3000000-0000-4000-8000-000000000005',
    'f3000000-0000-4000-8000-000000000001',
    'f3000000-0000-4000-8000-000000000002',
    'f3000000-0000-4000-8000-000000000003',
    'Menu Test Cook',
    null,
    'one_time',
    near_term_start::date,
    near_term_start::time,
    (near_term_start + interval '30 minutes')::time,
    'choose'
  );
end;
$$;

select throws_ok(
  $$select public.cancel_customer_booking('f3000000-0000-4000-8000-000000000005')$$,
  'P0001',
  'Changes are only allowed until 2 hours before the next visit',
  'Customers cannot cancel within 2 hours of the scheduled visit'
);

do $$
declare
  local_now timestamp := now() at time zone 'Asia/Kolkata';
  visit_date date := (now() at time zone 'Asia/Kolkata')::date;
  visit_start time;
  visit_end time;
begin
  if local_now::time <= time '00:29:59' then
    visit_start := time '00:00';
    visit_end := time '00:30';
  elsif local_now::time < time '23:40' then
    visit_start := (local_now::time - interval '15 minutes')::time;
    visit_end := (local_now::time + interval '15 minutes')::time;
  else
    visit_date := visit_date + 1;
    visit_start := time '00:30';
    visit_end := time '01:00';
  end if;

  insert into public.customer_bookings (
    id,
    customer_id,
    address_id,
    cook_id,
    cook_name,
    cuisine,
    schedule_type,
    subscription_start_date,
    weekdays,
    start_time,
    end_time,
    assignment_mode
  )
  values (
    'f3000000-0000-4000-8000-000000000006',
    'f3000000-0000-4000-8000-000000000001',
    'f3000000-0000-4000-8000-000000000002',
    'f3000000-0000-4000-8000-000000000003',
    'Menu Test Cook',
    null,
    'recurring',
    visit_date,
    array[extract(isodow from visit_date)::smallint],
    visit_start,
    visit_end,
    'choose'
  );
end;
$$;

select throws_ok(
  $$select public.cancel_customer_booking('f3000000-0000-4000-8000-000000000006')$$,
  'P0001',
  'Changes are only allowed until 2 hours before the next visit',
  'Customers cannot change an active recurring visit within the cutoff'
);

insert into public.cook_profiles (
  id,
  display_name,
  supported_cuisines,
  service_postal_codes,
  available_weekdays,
  available_from,
  available_to,
  evening_available_from,
  evening_available_to,
  is_active
)
values (
  'f3000000-0000-4000-8000-000000000007',
  'Weekdays Only Test Cook',
  array['Maharashtrian'],
  array['411001'],
  array[1, 2, 3, 4, 5]::smallint[],
  '08:00',
  '12:00',
  '16:00',
  '20:00',
  true
);

insert into public.cook_profiles (
  id,
  display_name,
  supported_cuisines,
  service_postal_codes,
  available_weekdays,
  available_from,
  available_to,
  evening_available_from,
  evening_available_to,
  is_active
)
values (
  'f3000000-0000-4000-8000-000000000008',
  'Weekly Test Cook',
  array['Maharashtrian'],
  array['411001'],
  array[1, 2, 3, 4, 5, 6, 7]::smallint[],
  '08:00',
  '12:00',
  '16:00',
  '20:00',
  true
);

insert into public.cook_service_areas (cook_id, service_area_id)
values
  ('f3000000-0000-4000-8000-000000000007', 'f3000000-0000-4000-8000-000000000005'),
  ('f3000000-0000-4000-8000-000000000008', 'f3000000-0000-4000-8000-000000000005');
update public.cook_profiles
set primary_service_area_id = 'f3000000-0000-4000-8000-000000000005'
where id in ('f3000000-0000-4000-8000-000000000007', 'f3000000-0000-4000-8000-000000000008');
insert into public.cook_documents (cook_id, kind, object_path, status)
select cook_id, kind, cook_id::text || '/' || kind, 'approved'
from unnest(array[
  'f3000000-0000-4000-8000-000000000007'::uuid,
  'f3000000-0000-4000-8000-000000000008'::uuid
]) as cook_id
cross join unnest(array['identity','address','police','photo']) as kind;

create temporary table created_weekly_booking as
select public.create_customer_booking_with_menu_and_party_size(
  'f3000000-0000-4000-8000-000000000002',
  'recurring',
  null,
  current_date + 14,
  array[1, 2, 3, 4, 5]::smallint[],
  '11:00',
  'choose',
  'f3000000-0000-4000-8000-000000000008',
  array[]::uuid[],
  array[]::uuid[],
  1::smallint
) as id;

create temporary table created_monthly_booking as
select public.create_customer_booking_with_menu_and_party_size(
  'f3000000-0000-4000-8000-000000000002',
  'recurring',
  null,
  current_date + 14,
  null,
  '11:00',
  'choose',
  'f3000000-0000-4000-8000-000000000004',
  array[]::uuid[],
  array[]::uuid[],
  1::smallint
) as id;

select ok(
  (
    select booking.recurrence_frequency = 'weekly'
      and booking.weekdays = array[1, 2, 3, 4, 5]::smallint[]
    from public.customer_bookings as booking
    where booking.id = (select id from created_weekly_booking)
  ),
  'Weekly bookings store all five weekdays in one series'
);
select ok(
  (
    select booking.recurrence_frequency = 'monthly'
      and booking.weekdays is null
    from public.customer_bookings as booking
    where booking.id = (select id from created_monthly_booking)
  ),
  'Monthly bookings store an explicit monthly frequency without weekly days'
);
select is(
  (
    select count(*)::integer
    from public.customer_bookings as booking
    where booking.customer_id = 'f3000000-0000-4000-8000-000000000001'
      and booking.recurrence_frequency = 'monthly'
      and booking.subscription_start_date = current_date + 14
      and booking.start_time = time '11:00'
  ),
  1,
  'A monthly series is stored once rather than duplicated into visit rows'
);
select is(
  public.monthly_recurrence_date(date '2030-01-31', 1),
  date '2030-02-28',
  'Monthly visits clamp the 31st to February month-end'
);
select is(
  public.monthly_recurrence_date(date '2030-01-31', 2),
  date '2030-03-31',
  'Monthly clamping keeps the original day-of-month anchor'
);
select is(
  (
    select count(*)::integer
    from public.find_available_cooks(
      'f3000000-0000-4000-8000-000000000002',
      null,
      'one_time',
      current_date + 14,
      null,
      null,
      '11:00',
      '12:00'
    ) as available
    where available.id = 'f3000000-0000-4000-8000-000000000004'
  ),
  0,
  'A one-time visit cannot overlap an existing monthly occurrence'
);
select is(
  (
    select count(*)::integer
    from public.find_available_cooks(
      'f3000000-0000-4000-8000-000000000002',
      null,
      'recurring',
      null,
      current_date + 30,
      array[1, 2, 3, 4, 5]::smallint[],
      '11:00',
      '12:00'
    ) as available
    where available.id = 'f3000000-0000-4000-8000-000000000004'
  ),
  0,
  'A weekly series cannot overlap an existing monthly series'
);
select is(
  (
    select count(*)::integer
    from public.find_available_cooks(
      'f3000000-0000-4000-8000-000000000002',
      null,
      'recurring',
      null,
      current_date + 14,
      null,
      '11:00',
      '12:00'
    ) as available
    where available.id = 'f3000000-0000-4000-8000-000000000004'
  ),
  0,
  'A monthly series cannot overlap a matching monthly series'
);
select is(
  (
    select count(*)::integer
    from public.find_available_cooks(
      'f3000000-0000-4000-8000-000000000002',
      null,
      'recurring',
      null,
      current_date + 30,
      null,
      '11:00',
      '12:00'
    ) as available
    where available.id = 'f3000000-0000-4000-8000-000000000007'
  ),
  0,
  'Monthly matching excludes cooks not available all seven weekdays'
);

select * from finish();
rollback;
