import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";

const container = process.env.RASOIGO_DISPOSABLE_DB_CONTAINER;
const customer = "a5000000-0000-4000-8000-000000000001";
const admin = "a5000000-0000-4000-8000-000000000002";
const original = "a5000000-0000-4000-8000-000000000003";
const replacement = "a5000000-0000-4000-8000-000000000004";
const area = "a5000000-0000-4000-8000-000000000005";
const address = "a5000000-0000-4000-8000-000000000006";
const booking = "a5000000-0000-4000-8000-000000000007";

function command(sql, applicationName) {
  return [
    "exec",
    "-i",
    "-e",
    `PGAPPNAME=${applicationName}`,
    container,
    "psql",
    "-X",
    "-U",
    "supabase_admin",
    "-d",
    "postgres",
    "-At",
    "-v",
    "ON_ERROR_STOP=1",
    "-c",
    sql,
  ];
}

function query(sql) {
  const result = spawnSync("docker", command(sql, "occurrence-race-query"), {
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

function runAsync(sql, name) {
  const child = spawn("docker", command(sql, name));
  let stderr = "";
  child.stderr.setEncoding("utf8").on("data", (chunk) => {
    stderr += chunk;
  });
  child.stdout.resume();
  return new Promise((resolve, reject) => {
    child.on("error", reject);
    child.on("close", (status) => resolve({ status, stderr }));
  });
}

async function waitForActivity(name, condition) {
  const deadline = Date.now() + 8_000;
  while (Date.now() < deadline) {
    if (
      query(
        `select exists (select 1 from pg_stat_activity where application_name = '${name}' and ${condition})`,
      ) === "t"
    )
      return;
    await delay(100);
  }
  throw new Error(
    `Concurrent session ${name} did not reach the expected state`,
  );
}

test("reassignment serializes with bookings and duplicate reassignment", async () => {
  assert.match(
    container ?? "",
    /^supabase_db_rasoigo_occurrence_[a-zA-Z0-9_-]+$/,
  );
  assert.equal(
    query("select current_setting('rasoigo.disposable_test', true)"),
    "phase2-occurrence",
  );
  const cleanup = `
    alter table public.booking_parent_change_events disable trigger booking_parent_change_events_immutable;
    delete from public.booking_parent_change_events where booking_id in
      ('${booking}','a5000000-0000-4000-8000-000000000011','a5000000-0000-4000-8000-000000000012');
    alter table public.booking_parent_change_events enable trigger booking_parent_change_events_immutable;
    alter table public.booking_occurrence_assignment_events disable trigger occurrence_assignment_events_immutable;
    delete from public.booking_occurrence_assignment_events where occurrence_id in
      ('a5000000-0000-4000-8000-000000000013','a5000000-0000-4000-8000-000000000014',
       'a5000000-0000-4000-8000-000000000016','a5000000-0000-4000-8000-000000000017');
    alter table public.booking_occurrence_assignment_events enable trigger occurrence_assignment_events_immutable;
    delete from public.booking_occurrences where id in
      ('a5000000-0000-4000-8000-000000000013','a5000000-0000-4000-8000-000000000014',
       'a5000000-0000-4000-8000-000000000016','a5000000-0000-4000-8000-000000000017');
    delete from public.booking_occurrence_assignment_audit where booking_id = '${booking}';
    delete from public.booking_occurrence_assignments where booking_id = '${booking}';
    delete from public.customer_bookings where customer_id = '${customer}';
    delete from public.catalogue_meal_dishes where subcategory_id = 'a5000000-0000-4000-8000-000000000008';
    delete from public.catalogue_subcategories where id = 'a5000000-0000-4000-8000-000000000008';
    delete from public.catalogue_dishes where id = 'a5000000-0000-4000-8000-000000000009';
    delete from public.cook_documents where cook_id in ('${original}','${replacement}');
    delete from public.cook_profiles where id in ('${original}','${replacement}')
      or (display_name like 'Occurrence Race Helper %' and service_postal_codes = array['454536']);
    delete from auth.users where id in ('${customer}','${admin}','${original}','${replacement}');
    delete from public.service_areas where id = '${area}';
  `;
  query(cleanup);
  try {
    query(`
      insert into auth.users (id,email,raw_user_meta_data) values
        ('${customer}','occurrence-race-customer@example.test','{"account_type":"customer","full_name":"Occurrence Race"}'),
        ('${admin}','occurrence-race-admin@example.test','{}'),
        ('${original}','occurrence-race-original@example.test','{}'),
        ('${replacement}','occurrence-race-replacement@example.test','{}');
      insert into public.service_areas (id,name,city,state,postal_codes,is_active)
      values ('${area}','Occurrence Race Area','Pune','Maharashtra',array['454536'],true);
      insert into public.customer_addresses (id,user_id,label,address_line_1,city,state,postal_code,service_area_id)
      values ('${address}','${customer}','Home','1 Test Street','Pune','Maharashtra','454536','${area}');
      insert into public.cook_profiles (id,display_name,supported_cuisines,can_cook_non_veg,
        service_postal_codes,available_weekdays,available_from,available_to,evening_available_from,evening_available_to,is_active)
      values
        ('${original}','Occurrence Race Original',array['North Indian'],true,array['454536'],array[1,2,3,4,5,6,7]::smallint[],'08:00','14:00','16:00','18:00',true),
        ('${replacement}','Occurrence Race Replacement',array['North Indian'],true,array['454536'],array[1,2,3,4,5,6,7]::smallint[],'08:00','14:00','16:00','18:00',true);
      insert into public.cook_profiles (display_name,supported_cuisines,can_cook_non_veg,service_postal_codes,
        available_weekdays,available_from,available_to,is_active)
      select 'Occurrence Race Helper ' || n,array['North Indian'],n <= 2,array['454536'],
        array[1,2,3,4,5,6,7]::smallint[],'08:00','18:00',true from generate_series(1,10) n;
      insert into public.cook_service_areas (cook_id,service_area_id)
      values ('${original}','${area}'),('${replacement}','${area}');
      update public.cook_profiles set primary_service_area_id = '${area}' where id in ('${original}','${replacement}');
      insert into public.cook_documents (cook_id,kind,object_path,status)
      select cook,kind,cook::text || '/' || kind,'approved'
      from unnest(array['${original}','${replacement}']::uuid[]) cook,
        unnest(array['identity','address','police','photo']) kind;
      insert into public.catalogue_meals (id,name,sort_order,is_active)
      values ('breakfast','Breakfast',1,true) on conflict (id) do nothing;
      insert into public.catalogue_subcategories (id,meal_id,name,sort_order,is_active)
      values ('a5000000-0000-4000-8000-000000000008','breakfast','Race dishes',1,true);
      insert into public.catalogue_dishes (id,name,dietary_type,is_active)
      values ('a5000000-0000-4000-8000-000000000009','Race Dish','vegetarian',true);
      insert into public.catalogue_meal_dishes (subcategory_id,dish_id,is_active)
      values ('a5000000-0000-4000-8000-000000000008','a5000000-0000-4000-8000-000000000009',true);
      insert into public.customer_bookings
        (id,customer_id,address_id,cook_id,cook_name,party_size,schedule_type,subscription_start_date,
         weekdays,start_time,end_time,assignment_mode)
      values ('${booking}','${customer}','${address}','${original}','Occurrence Race Original',2,'recurring',
        (now() at time zone 'Asia/Kolkata')::date + 14
          + ((1 - extract(isodow from (now() at time zone 'Asia/Kolkata')::date + 14)::integer + 7) % 7),
        array[1,2,3,4,5]::smallint[],'10:30','11:30','choose');
    `);
    const occurrenceDate = `(select subscription_start_date from public.customer_bookings where id = '${booking}')`;
    const reassign = `select public.reassign_booking_occurrence('${booking}',${occurrenceDate},'${replacement}','${admin}','Coverage')`;
    const first = runAsync(
      `begin; set local role service_role; ${reassign}; select pg_sleep(8); commit;`,
      "occurrence-first",
    );
    await waitForActivity("occurrence-first", "wait_event = 'PgSleep'");
    const second = runAsync(
      `
      begin;
      select set_config('request.jwt.claim.sub','${customer}',true);
      set local role authenticated;
      select public.create_one_time_booking_with_quote(
        'a5000000-0000-4000-8000-000000000010','${address}',${occurrenceDate},
        '10:30','choose','${replacement}',
        array['a5000000-0000-4000-8000-000000000009']::uuid[],
        array[]::uuid[],2::smallint,null,119,119);
      commit;
    `,
      "occurrence-booking",
    );
    const third = runAsync(
      `begin; set local role service_role; ${reassign}; commit;`,
      "occurrence-duplicate",
    );
    await waitForActivity("occurrence-booking", "wait_event_type = 'Lock'");
    await waitForActivity("occurrence-duplicate", "wait_event_type = 'Lock'");
    const [assigned, rejectedBooking, rejectedDuplicate] = await Promise.all([
      first,
      second,
      third,
    ]);
    assert.equal(assigned.status, 0, assigned.stderr);
    assert.notEqual(rejectedBooking.status, 0);
    assert.notEqual(rejectedDuplicate.status, 0);
    assert.match(rejectedDuplicate.stderr, /already assigned/);
    assert.equal(
      query(
        `select count(*) from public.customer_bookings where customer_id = '${customer}'`,
      ),
      "1",
    );
    assert.equal(
      query(
        `select count(*) from public.booking_occurrence_assignment_audit where booking_id = '${booking}'`,
      ),
      "1",
    );

    query(`
      insert into public.customer_bookings
        (id,customer_id,address_id,cook_id,cook_name,party_size,schedule_type,subscription_start_date,
         weekdays,start_time,end_time,assignment_mode)
      values
        ('a5000000-0000-4000-8000-000000000011','${customer}','${address}','${original}',
         'Occurrence Race Original',2,'recurring',(now() at time zone 'Asia/Kolkata')::date + 40,
         array[1,2,3,4,5]::smallint[],'09:00','10:00','choose'),
        ('a5000000-0000-4000-8000-000000000012','${customer}','${address}','${original}',
         'Occurrence Race Original',2,'recurring',(now() at time zone 'Asia/Kolkata')::date + 40,
         array[1,2,3,4,5]::smallint[],'09:00','10:00','choose');
      insert into public.booking_occurrences (id,booking_id,service_date,start_time,end_time)
      values
        ('a5000000-0000-4000-8000-000000000013','a5000000-0000-4000-8000-000000000011',
         (now() at time zone 'Asia/Kolkata')::date + 10,'09:00','10:00'),
        ('a5000000-0000-4000-8000-000000000014','a5000000-0000-4000-8000-000000000012',
         (now() at time zone 'Asia/Kolkata')::date + 10,'09:00','10:00');
    `);
    const date = `(now() at time zone 'Asia/Kolkata')::date + 10`;
    const assignment = (bookingId, occurrenceId) =>
      `select public.assign_booking_occurrence('${bookingId}','${occurrenceId}',${date},'${replacement}','${admin}','Coverage')`;
    const firstAssignment = runAsync(
      `begin; set local role service_role; ${assignment("a5000000-0000-4000-8000-000000000011", "a5000000-0000-4000-8000-000000000013")}; select pg_sleep(8); commit;`,
      "assignment-first",
    );
    await waitForActivity("assignment-first", "wait_event = 'PgSleep'");
    const duplicateAssignment = runAsync(
      `begin; set local role service_role; ${assignment("a5000000-0000-4000-8000-000000000011", "a5000000-0000-4000-8000-000000000013")}; commit;`,
      "assignment-duplicate",
    );
    const conflictingAssignment = runAsync(
      `begin; set local role service_role; ${assignment("a5000000-0000-4000-8000-000000000012", "a5000000-0000-4000-8000-000000000014")}; commit;`,
      "assignment-conflict",
    );
    const conflictingLegacy = runAsync(
      `begin; select set_config('request.jwt.claim.sub','${customer}',true);
       set local role authenticated;
       select public.create_one_time_booking_with_quote(
         'a5000000-0000-4000-8000-000000000015','${address}',${date},'09:00','choose','${replacement}',
         array['a5000000-0000-4000-8000-000000000009']::uuid[],array[]::uuid[],2::smallint,null,119,119);
       commit;`,
      "assignment-legacy",
    );
    await waitForActivity("assignment-duplicate", "wait_event_type = 'Lock'");
    await waitForActivity("assignment-conflict", "wait_event_type = 'Lock'");
    await waitForActivity("assignment-legacy", "wait_event_type = 'Lock'");
    const [winner, duplicate, conflict, legacy] = await Promise.all([
      firstAssignment,
      duplicateAssignment,
      conflictingAssignment,
      conflictingLegacy,
    ]);
    assert.equal(winner.status, 0, winner.stderr);
    assert.notEqual(duplicate.status, 0);
    assert.match(duplicate.stderr, /already assigned or unavailable/);
    assert.notEqual(conflict.status, 0);
    assert.match(conflict.stderr, /not eligible or available/);
    assert.notEqual(legacy.status, 0);
    assert.match(legacy.stderr, /no longer available/);
    assert.equal(
      query(`select count(*) from public.booking_occurrence_assignment_events
      where occurrence_id in ('a5000000-0000-4000-8000-000000000013','a5000000-0000-4000-8000-000000000014')`),
      "1",
    );
    assert.equal(
      query(`select count(*) from public.booking_occurrences
      where id in ('a5000000-0000-4000-8000-000000000013','a5000000-0000-4000-8000-000000000014')
      and status = 'scheduled' and assigned_cook_id = '${replacement}'`),
      "1",
    );
    const actionTest = spawnSync(
      "pnpm",
      [
        "exec",
        "vitest",
        "run",
        "tests/unit/occurrence-assignment-integration.test.ts",
      ],
      { encoding: "utf8", env: process.env },
    );
    assert.equal(
      actionTest.status,
      0,
      `${actionTest.stdout}\n${actionTest.stderr}`,
    );
    query(`insert into public.booking_occurrences (id,booking_id,service_date,start_time,end_time)
      values ('a5000000-0000-4000-8000-000000000017','a5000000-0000-4000-8000-000000000011',
        (now() at time zone 'Asia/Kolkata')::date + 12,'09:00','10:00')`);
    const assignmentBeforeCancellation = runAsync(
      `begin; set local role service_role;
       select public.assign_booking_occurrence('a5000000-0000-4000-8000-000000000011',
         'a5000000-0000-4000-8000-000000000017',(now() at time zone 'Asia/Kolkata')::date + 12,
         '${replacement}','${admin}','Coverage');
       select pg_sleep(8); commit;`,
      "assignment-before-cancellation",
    );
    await waitForActivity(
      "assignment-before-cancellation",
      "wait_event = 'PgSleep'",
    );
    const concurrentCancellation = runAsync(
      `begin; select set_config('request.jwt.claim.sub','${customer}',true);
       set local role authenticated;
       select public.cancel_customer_booking('a5000000-0000-4000-8000-000000000011'); commit;`,
      "cancellation-after-assignment",
    );
    await waitForActivity(
      "cancellation-after-assignment",
      "wait_event_type = 'Lock'",
    );
    const [raceAssignment, cancelled] = await Promise.all([
      assignmentBeforeCancellation,
      concurrentCancellation,
    ]);
    assert.equal(raceAssignment.status, 0, raceAssignment.stderr);
    assert.equal(cancelled.status, 0, cancelled.stderr);
    assert.equal(
      query(`select status || ':' || coalesce(assigned_cook_id::text,'none')
      from public.booking_occurrences where id = 'a5000000-0000-4000-8000-000000000017'`),
      "cancelled:none",
    );
    assert.equal(
      query(`select count(*) from public.booking_occurrence_assignment_events
      where occurrence_id = 'a5000000-0000-4000-8000-000000000017'
      and ((new_status = 'scheduled' and actor_id = '${admin}')
        or (new_status = 'cancelled' and actor_id = '${customer}'))`),
      "2",
    );
    assert.equal(
      query(`select count(*) from public.booking_parent_change_events
      where booking_id = 'a5000000-0000-4000-8000-000000000011' and actor_id = '${customer}'`),
      "1",
    );
  } finally {
    query(cleanup);
  }
});
