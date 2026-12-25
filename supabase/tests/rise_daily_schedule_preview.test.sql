begin;

select plan(18);

select ok(
  not has_function_privilege('anon', 'public.preview_rise_daily_schedule(jsonb)', 'execute'),
  'anonymous users cannot preview daily schedules'
);
select ok(
  has_function_privilege('authenticated', 'public.preview_rise_daily_schedule(jsonb)', 'execute'),
  'authenticated users can preview daily schedules'
);

set local role service_role;
update public.platform_settings set numeric_value = 20 where key = 'rise_default_travel_minutes';
update public.platform_settings set numeric_value = 6 where key = 'rise_visit_buffer_minutes';
reset role;
set local role authenticated;

select ok(
  (select fits_capacity_and_travel from public.preview_rise_daily_schedule('[]'::jsonb)),
  'an empty day fits within capacity and travel constraints'
);
select is(
  (select travel_minutes from public.preview_rise_daily_schedule(
    '[{"start_time":"11:06","duration_minutes":90,"address_id":"00000000-0000-4000-8000-000000000001"},{"start_time":"09:00","duration_minutes":120,"address_id":"00000000-0000-4000-8000-000000000001"}]'::jsonb)),
  0::bigint,
  'consecutive visits at the same saved address require no travel'
);
select ok(
  (select fits_capacity_and_travel from public.preview_rise_daily_schedule(
    '[{"start_time":"11:06","duration_minutes":90,"address_id":"00000000-0000-4000-8000-000000000001"},{"start_time":"09:00","duration_minutes":120,"address_id":"00000000-0000-4000-8000-000000000001"}]'::jsonb)),
  'an unordered same-address schedule with a six-minute gap fits'
);
select is(
  (select travel_minutes from public.preview_rise_daily_schedule(
    '[{"start_time":"09:00","duration_minutes":120,"address_id":"00000000-0000-4000-8000-000000000001"},{"start_time":"11:26","duration_minutes":90,"address_id":"00000000-0000-4000-8000-000000000002"}]'::jsonb)),
  20::bigint,
  'different addresses use the configured travel estimate'
);
select ok(
  (select fits_capacity_and_travel from public.preview_rise_daily_schedule(
    '[{"start_time":"09:00","duration_minutes":120,"address_id":"00000000-0000-4000-8000-000000000001"},{"start_time":"11:26","duration_minutes":90,"address_id":"00000000-0000-4000-8000-000000000002"}]'::jsonb)),
  'a gap exactly equal to buffer plus travel is allowed'
);
select ok(
  (select has_insufficient_gap and not fits_capacity_and_travel from public.preview_rise_daily_schedule(
    '[{"start_time":"09:00","duration_minutes":120,"address_id":"00000000-0000-4000-8000-000000000001"},{"start_time":"11:25","duration_minutes":90,"address_id":"00000000-0000-4000-8000-000000000002"}]'::jsonb)),
  'a gap one minute shorter than buffer plus travel fails'
);
select ok(
  (select has_insufficient_gap and not fits_capacity_and_travel from public.preview_rise_daily_schedule(
    '[{"start_time":"09:00","duration_minutes":120,"address_id":"00000000-0000-4000-8000-000000000001"},{"start_time":"11:05","duration_minutes":90,"address_id":"00000000-0000-4000-8000-000000000001"}]'::jsonb)),
  'same-address visits still require the per-visit buffer'
);
select ok(
  (select has_overlap and not fits_capacity_and_travel from public.preview_rise_daily_schedule(
    '[{"start_time":"09:00","duration_minutes":120,"address_id":"00000000-0000-4000-8000-000000000001"},{"start_time":"10:59","duration_minutes":90,"address_id":"00000000-0000-4000-8000-000000000001"}]'::jsonb)),
  'overlapping visits fail'
);
select ok(
  (select fits_capacity_and_travel and remaining_minutes = 0 from public.preview_rise_daily_schedule(
    '[{"start_time":"09:00","duration_minutes":474,"address_id":"00000000-0000-4000-8000-000000000001"}]'::jsonb)),
  'exactly 480 minutes including buffer fits'
);
select ok(
  (select not within_capacity and not fits_capacity_and_travel from public.preview_rise_daily_schedule(
    '[{"start_time":"09:00","duration_minutes":475,"address_id":"00000000-0000-4000-8000-000000000001"}]'::jsonb)),
  '481 minutes exceeds the daily capacity'
);
select ok(
  (select exceeds_day and not fits_capacity_and_travel from public.preview_rise_daily_schedule(
    '[{"start_time":"23:00","duration_minutes":60,"address_id":"00000000-0000-4000-8000-000000000001"}]'::jsonb)),
  'work extending beyond midnight including the buffer fails'
);
select ok(
  (select fits_capacity_and_travel from public.preview_rise_daily_schedule(
    '[{"start_time":"23:00","duration_minutes":54,"address_id":"00000000-0000-4000-8000-000000000001"}]'::jsonb)),
  'work ending exactly at midnight fits'
);
select throws_ok(
  $$ select * from public.preview_rise_daily_schedule(null) $$,
  'P0001', 'Provide an array of visits for one day',
  'missing schedules are not treated as an empty day'
);
select throws_ok(
  $$ select * from public.preview_rise_daily_schedule('[{"start_time":"09:00","duration_minutes":90}]'::jsonb) $$,
  'P0001', 'Each visit needs a valid start time, duration, and saved address ID',
  'a missing address is rejected'
);
select throws_ok(
  $$ select * from public.preview_rise_daily_schedule('[{"start_time":"24:00","duration_minutes":90,"address_id":"00000000-0000-4000-8000-000000000001"}]'::jsonb) $$,
  'P0001', 'Each visit needs a valid start time, duration, and saved address ID',
  'an invalid start time is rejected'
);

reset role;
delete from public.platform_settings where key = 'rise_default_travel_minutes';
set local role authenticated;
select throws_ok(
  $$ select * from public.preview_rise_daily_schedule('[]'::jsonb) $$,
  'P0001', 'RISE travel and buffer settings must be configured',
  'missing travel configuration is never treated as zero'
);

select * from finish();
rollback;
