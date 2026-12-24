begin;

select plan(28);

select ok(
  not has_function_privilege('anon', 'public.calculate_visit_duration(integer,integer)', 'execute'),
  'anonymous users cannot calculate visit durations'
);
select ok(
  has_function_privilege('authenticated', 'public.calculate_visit_duration(integer,integer)', 'execute'),
  'authenticated users can calculate visit durations'
);
select ok(
  not has_function_privilege('authenticated', 'public.publish_visit_duration_rules(jsonb,uuid)', 'execute'),
  'authenticated users cannot publish rule versions'
);
select ok(
  not has_table_privilege('service_role', 'public.visit_duration_rules', 'update'),
  'published rules cannot be modified directly by the service role'
);
select ok(
  not has_table_privilege('service_role', 'public.visit_duration_rule_versions', 'insert'),
  'rule versions can only be published through the service function'
);

set local role service_role;

create temporary table duration_test_versions as
select public.publish_visit_duration_rules(
  '[
    {"min_people":1,"max_people":2,"dish_count":2,"duration_minutes":60,"is_exact_match":false},
    {"min_people":3,"max_people":4,"dish_count":2,"duration_minutes":90,"is_exact_match":false},
    {"min_people":4,"max_people":5,"dish_count":3,"duration_minutes":120,"is_exact_match":false},
    {"min_people":5,"max_people":6,"dish_count":3,"duration_minutes":150,"is_exact_match":false},
    {"min_people":6,"max_people":7,"dish_count":4,"duration_minutes":210,"is_exact_match":false},
    {"min_people":7,"max_people":8,"dish_count":5,"duration_minutes":240,"is_exact_match":false},
    {"min_people":5,"max_people":5,"dish_count":3,"duration_minutes":120,"is_exact_match":true}
  ]'::jsonb,
  null
) as version;

select is((select duration_minutes from public.calculate_visit_duration(1, 2)), 60, 'one person and two dishes take 60 minutes');
select is((select duration_minutes from public.calculate_visit_duration(2, 2)), 60, 'two people and two dishes take 60 minutes');
select is((select duration_minutes from public.calculate_visit_duration(3, 2)), 90, 'three people and two dishes take 90 minutes');
select is((select duration_minutes from public.calculate_visit_duration(4, 2)), 90, 'four people and two dishes take 90 minutes');
select is((select duration_minutes from public.calculate_visit_duration(4, 3)), 120, 'four people and three dishes take 120 minutes');
select is((select duration_minutes from public.calculate_visit_duration(5, 3)), 120, 'the five-person exception takes precedence');
select is((select duration_minutes from public.calculate_visit_duration(6, 3)), 150, 'six people and three dishes take 150 minutes');
select is((select duration_minutes from public.calculate_visit_duration(6, 4)), 210, 'six people and four dishes take 210 minutes');
select is((select duration_minutes from public.calculate_visit_duration(7, 4)), 210, 'seven people and four dishes take 210 minutes');
select is((select duration_minutes from public.calculate_visit_duration(7, 5)), 240, 'seven people and five dishes take 240 minutes');
select is((select duration_minutes from public.calculate_visit_duration(8, 5)), 240, 'eight people and five dishes take 240 minutes');
select is(
  (select status from public.calculate_visit_duration(5, 3)),
  'resolved',
  'a unique matching exception is resolved'
);

select is(
  (select status from public.calculate_visit_duration(5, 2)),
  'operational_review',
  'unsupported combinations require operational review'
);
select is(
  (select duration_minutes from public.calculate_visit_duration(1, 0)),
  null::integer,
  'an unsupported combination does not invent a duration'
);
select throws_ok(
  $$ select * from public.calculate_visit_duration(0, 2) $$,
  'P0001', 'Choose a valid household size and dish count',
  'invalid household sizes are rejected'
);
select throws_ok(
  $$ select * from public.calculate_visit_duration(1, -1) $$,
  'P0001', 'Choose a valid household size and dish count',
  'negative dish counts are rejected'
);
select throws_ok(
  $$ select * from public.calculate_visit_duration(null, 2) $$,
  'P0001', 'Choose a valid household size and dish count',
  'a missing household size is rejected'
);
select ok(
  (
    select rule.is_exact_match
    from public.calculate_visit_duration(5, 3) as result
    join public.visit_duration_rules as rule on rule.id = result.duration_rule_id
    where rule.version = result.duration_rule_version
  ),
  'the result identifies the exact rule and its version'
);
select throws_ok(
  $$ select public.publish_visit_duration_rules('[]'::jsonb, null) $$,
  'P0001', 'At least one duration rule is required',
  'an empty version cannot replace the active rules'
);
select is(
  (select duration_rule_version from public.calculate_visit_duration(5, 3)),
  (select version from duration_test_versions),
  'a rejected publication preserves the active version'
);

select public.publish_visit_duration_rules(
  '[
    {"min_people":3,"max_people":5,"dish_count":2,"duration_minutes":90,"is_exact_match":false},
    {"min_people":5,"max_people":6,"dish_count":2,"duration_minutes":110,"is_exact_match":false},
    {"min_people":4,"max_people":4,"dish_count":2,"duration_minutes":80,"is_exact_match":true},
    {"min_people":4,"max_people":4,"dish_count":2,"duration_minutes":85,"is_exact_match":true}
  ]'::jsonb,
  null
);

select is(
  (select status from public.calculate_visit_duration(5, 2)),
  'operational_review',
  'overlapping ordinary rules require review'
);
select is(
  (select status from public.calculate_visit_duration(4, 2)),
  'operational_review',
  'multiple exact exceptions require review'
);
select is(
  (select count(*) from public.visit_duration_rules
   where version = (select version from duration_test_versions)),
  7::bigint,
  'publishing a new version preserves earlier rules'
);

select * from finish();
rollback;
