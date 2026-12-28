begin;

select plan(21);

select ok(
  not has_function_privilege('anon', 'public.preview_rise_subscription_visit_durations(date,text,integer,integer,text[],integer,jsonb)', 'execute'),
  'anonymous users cannot preview recurring visit durations'
);
select ok(
  has_function_privilege('authenticated', 'public.preview_rise_subscription_visit_durations(date,text,integer,integer,text[],integer,jsonb)', 'execute'),
  'authenticated users can preview recurring visit durations'
);

set local role service_role;
select public.publish_visit_duration_rules(
  '[
    {"min_people":1,"max_people":2,"dish_count":2,"duration_minutes":60,"is_exact_match":false},
    {"min_people":3,"max_people":4,"dish_count":2,"duration_minutes":90,"is_exact_match":false},
    {"min_people":4,"max_people":5,"dish_count":3,"duration_minutes":120,"is_exact_match":false},
    {"min_people":5,"max_people":6,"dish_count":3,"duration_minutes":150,"is_exact_match":false},
    {"min_people":5,"max_people":5,"dish_count":3,"duration_minutes":120,"is_exact_match":true}
  ]'::jsonb,
  null
);
reset role;

create temporary table rise_preview_fixtures as
with plans(name, meals, counts) as (
  values
    ('twice', array['dinner', 'lunch'], array[2,3,3,2,2,3,3,2,2,3,3,2]),
    ('once', array['lunch'], array[2,3,3,3,3,3]),
    ('resolved', array['lunch'], array[2,3,2,3,2,3])
)
select plans.name, jsonb_agg(
  jsonb_build_object(
    'service_date', candidates.service_date,
    'meal_type', candidates.meal_type,
    'dish_count', plans.counts[candidates.position]
  ) order by candidates.service_date desc, candidates.meal_type desc
) as dishes
from plans
cross join lateral (
  select generated.service_date, generated.meal_type,
    row_number() over (
      order by generated.service_date,
        case generated.meal_type when 'lunch' then 0 else 1 end
    )::integer as position
  from public.generate_rise_subscription_meal_visits(
    '2030-01-03', 'weekly', 0, 7, plans.meals
  ) as generated
) as candidates
group by plans.name;

grant select on rise_preview_fixtures to authenticated;
set local role authenticated;

select is(
  (select count(*) from public.preview_rise_subscription_visit_durations(
    '2030-01-03', 'weekly', 0, 7, array['dinner', 'lunch'], 4,
    (select dishes from rise_preview_fixtures where name = 'twice'))),
  12::bigint,
  'a twice-daily week contains twelve independently calculated visits'
);
select is(
  (select duration_minutes from public.preview_rise_subscription_visit_durations(
    '2030-01-03', 'weekly', 0, 7, array['dinner', 'lunch'], 4,
    (select dishes from rise_preview_fixtures where name = 'twice'))
   where service_date = '2030-01-03' and meal_type = 'lunch'),
  90,
  'an unordered selection is matched to its specified date and meal'
);
select is(
  (select duration_minutes from public.preview_rise_subscription_visit_durations(
    '2030-01-03', 'weekly', 0, 7, array['dinner', 'lunch'], 4,
    (select dishes from rise_preview_fixtures where name = 'twice'))
   where service_date = '2030-01-03' and meal_type = 'dinner'),
  120,
  'dinner can have a different duration from lunch on the same date'
);
select is(
  (select duration_minutes from public.preview_rise_subscription_visit_durations(
    '2030-01-03', 'weekly', 0, 7, array['lunch', 'dinner'], 4,
    (select dishes from rise_preview_fixtures where name = 'twice'))
   where service_date = '2030-01-04' and meal_type = 'lunch'),
  120,
  'the same meal may have a different dish count on another date'
);
select is(
  (select status from public.preview_rise_subscription_visit_durations(
    '2030-01-03', 'weekly', 0, 7, array['lunch'], 5,
    (select dishes from rise_preview_fixtures where name = 'once'))
   where service_date = '2030-01-03'),
  'operational_review',
  'an unsupported visit is marked for operational review'
);
select is(
  (select duration_minutes from public.preview_rise_subscription_visit_durations(
    '2030-01-03', 'weekly', 0, 7, array['lunch'], 5,
    (select dishes from rise_preview_fixtures where name = 'once'))
   where service_date = '2030-01-03'),
  null::integer,
  'an unsupported visit has no invented duration'
);
select is(
  (select duration_minutes from public.preview_rise_subscription_visit_durations(
    '2030-01-03', 'weekly', 0, 7, array['lunch'], 5,
    (select dishes from rise_preview_fixtures where name = 'once'))
   where service_date = '2030-01-04'),
  120,
  'the five-person exception is applied to an individual visit'
);
select ok(
  (select bool_and(duration_rule_id is not null and duration_rule_version is not null)
   from public.preview_rise_subscription_visit_durations(
    '2030-01-03', 'weekly', 0, 7, array['lunch'], 4,
    (select dishes from rise_preview_fixtures where name = 'resolved'))),
  'resolved durations include their rule identifiers and versions'
);
select throws_ok(
  $$ select * from public.preview_rise_subscription_visit_durations('2030-01-03', 'weekly', 0, 7, array['lunch'], null, (select dishes from rise_preview_fixtures where name = 'once')) $$,
  'P0001', 'Choose a valid household size',
  'a missing household size is rejected'
);
select throws_ok(
  $$ select * from public.preview_rise_subscription_visit_durations('2030-01-03', 'weekly', 0, 7, array['lunch'], 9, (select dishes from rise_preview_fixtures where name = 'once')) $$,
  'P0001', 'Choose a valid household size',
  'an unsupported household size is rejected'
);
select throws_ok(
  $$ select * from public.preview_rise_subscription_visit_durations('2030-01-03', 'weekly', 0, 7, array['lunch'], 4, null) $$,
  'P0001', 'Provide a dish selection for every visit candidate',
  'missing visit selections are rejected'
);
select throws_ok(
  $$ select * from public.preview_rise_subscription_visit_durations('2030-01-03', 'weekly', 0, 7, array['lunch'], 4, '{}'::jsonb) $$,
  'P0001', 'Provide a dish selection for every visit candidate',
  'a non-array selection is rejected'
);
select throws_ok(
  $$ select * from public.preview_rise_subscription_visit_durations('2030-01-03', 'weekly', 0, 7, array['lunch'], 4, '[{"service_date":"2030-01-03","meal_type":"lunch","dish_count":0}]'::jsonb) $$,
  'P0001', 'Each visit must have a date, meal, and positive integer dish count',
  'a zero dish count is rejected'
);
select throws_ok(
  $$ select * from public.preview_rise_subscription_visit_durations('2030-01-03', 'weekly', 0, 7, array['lunch'], 4, '[{"service_date":"2030-01-03","meal_type":"lunch","dish_count":"2"}]'::jsonb) $$,
  'P0001', 'Each visit must have a date, meal, and positive integer dish count',
  'a string dish count is rejected'
);
select throws_ok(
  $$ select * from public.preview_rise_subscription_visit_durations('2030-01-03', 'weekly', 0, 7, array['lunch'], 4, '[{"service_date":"2030-01-03","meal_type":"lunch","dish_count":2.5}]'::jsonb) $$,
  'P0001', 'Each visit must have a date, meal, and positive integer dish count',
  'a fractional dish count is rejected'
);
select throws_ok(
  $$ select * from public.preview_rise_subscription_visit_durations('2030-01-03', 'weekly', 0, 7, array['lunch'], 4, '[]'::jsonb) $$,
  'P0001', 'Provide exactly one dish selection for each generated date and meal',
  'missing candidates are rejected'
);
select throws_ok(
  $$ select * from public.preview_rise_subscription_visit_durations('2030-01-03', 'weekly', 0, 7, array['lunch'], 4, (select jsonb_set(dishes, '{0}', dishes -> 1) from rise_preview_fixtures where name = 'once')) $$,
  'P0001', 'Provide exactly one dish selection for each generated date and meal',
  'duplicate date and meal selections are rejected'
);
select throws_ok(
  $$ select * from public.preview_rise_subscription_visit_durations('2030-01-03', 'weekly', 0, 7, array['lunch'], 4, (select jsonb_set(dishes, '{0,service_date}', '"2030-02-01"'::jsonb) from rise_preview_fixtures where name = 'once')) $$,
  'P0001', 'Provide exactly one dish selection for each generated date and meal',
  'a date outside the generated period is rejected'
);
select throws_ok(
  $$ select * from public.preview_rise_subscription_visit_durations('2030-01-03', 'weekly', 0, null, array['lunch'], 4, (select dishes from rise_preview_fixtures where name = 'once')) $$,
  'P0001', 'Choose a weekly off from Monday (1) to Sunday (7)',
  'the weekly off must still be explicitly supplied'
);

select * from finish();
rollback;
