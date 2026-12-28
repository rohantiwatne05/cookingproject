import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";

const container = "supabase_db_rasoigo_frontend_disposable_60f7";
const customer = "c1510000-0000-4000-8000-000000000001";
const admin = "c1510000-0000-4000-8000-000000000002";
const a = "c1510000-0000-4000-8000-000000000003";
const b = "c1510000-0000-4000-8000-000000000004";
const c = "c1510000-0000-4000-8000-000000000005";
const area = "c1510000-0000-4000-8000-000000000006";
const address = "c1510000-0000-4000-8000-000000000007";
const booking = "c1510000-0000-4000-8000-000000000008";
const occurrence = "c1510000-0000-4000-8000-000000000009";
const unassigned = "c1510000-0000-4000-8000-000000000010";
const firstBooking = "c1510000-0000-4000-8000-000000000011";
const secondBooking = "c1510000-0000-4000-8000-000000000012";
const firstVisit = "c1510000-0000-4000-8000-000000000013";
const secondVisit = "c1510000-0000-4000-8000-000000000014";

function args(sql, name) {
  return [
    "exec",
    "-i",
    "-e",
    `PGAPPNAME=${name}`,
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
  const result = spawnSync("docker", args(sql, "task15-query"), {
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}
function concurrent(sql, name) {
  const child = spawn("docker", args(sql, name));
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
async function waitFor(name, condition) {
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    if (
      query(
        `select exists(select 1 from pg_stat_activity where application_name='${name}' and ${condition})`,
      ) === "t"
    )
      return;
    await delay(50);
  }
  throw new Error(
    `Concurrent session ${name} did not reach the expected state`,
  );
}

test("concurrent reassignment and cross-booking assignments serialize", async () => {
  const identity = spawnSync(
    "docker",
    [
      "inspect",
      container,
      "--format",
      '{{index .Config.Labels "com.supabase.cli.project"}}',
    ],
    { encoding: "utf8" },
  );
  assert.equal(identity.status, 0);
  assert.equal(identity.stdout.trim(), "rasoigo_frontend_disposable_60f7");
  assert.equal(
    query(
      `select count(*) from auth.users where id in ('${customer}','${admin}','${a}','${b}','${c}')`,
    ),
    "0",
  );
  assert.equal(
    query(
      `select count(*) from public.customer_bookings where id in ('${booking}','${firstBooking}','${secondBooking}')`,
    ),
    "0",
  );
  assert.equal(
    query(
      `select count(*) from public.booking_occurrences where id in ('${occurrence}','${unassigned}','${firstVisit}','${secondVisit}')`,
    ),
    "0",
  );
  assert.equal(
    query(`select count(*) from public.cook_profiles where id in
    (select ('c1520000-0000-4000-8000-' || lpad(n::text,12,'0'))::uuid from generate_series(1,10) n)`),
    "0",
  );
  assert.equal(
    query(`select count(*) from public.service_areas where id='${area}'`),
    "0",
  );
  let inserted = false;
  try {
    query(`
      begin;
      insert into auth.users (id,email,raw_user_meta_data) values
        ('${customer}','task15-race-customer@example.test','{"account_type":"customer","full_name":"Test"}'),
        ('${admin}','task15-race-admin@example.test','{}'),
        ('${a}','task15-race-a@example.test','{}'),
        ('${b}','task15-race-b@example.test','{}'),
        ('${c}','task15-race-c@example.test','{}');
      insert into public.service_areas (id,name,city,state,postal_codes,is_active)
        values ('${area}','Task 15 race','Pune','Maharashtra',array['454540'],true);
      insert into public.customer_addresses (id,user_id,label,address_line_1,city,state,postal_code,service_area_id)
        values ('${address}','${customer}','Home','Test street','Pune','Maharashtra','454540','${area}');
      insert into public.cook_profiles (id,display_name,supported_cuisines,can_cook_non_veg,service_postal_codes,
        available_weekdays,available_from,available_to,evening_available_from,evening_available_to,is_active)
      select cook,'Task 15 race cook',array['North Indian'],true,array['454540'],
        array[1,2,3,4,5,6,7]::smallint[],'08:00','14:00','16:00','18:00',true
      from unnest(array['${a}','${b}','${c}']::uuid[]) cook;
      insert into public.cook_profiles (id,display_name,supported_cuisines,can_cook_non_veg,
        service_postal_codes,available_weekdays,available_from,available_to,is_active)
      select ('c1520000-0000-4000-8000-' || lpad(n::text,12,'0'))::uuid,
        'Task 15 race helper ' || n,array['North Indian'],true,array['454540'],
        array[1,2,3,4,5,6,7]::smallint[],'08:00','20:00',true from generate_series(1,10) n;
      insert into public.cook_service_areas (cook_id,service_area_id)
      select cook,'${area}' from unnest(array['${a}','${b}','${c}']::uuid[]) cook;
      update public.cook_profiles set primary_service_area_id='${area}' where id in ('${a}','${b}','${c}');
      insert into public.cook_documents (cook_id,kind,object_path,status)
      select cook,kind,cook::text || '/task15/' || kind,'approved'
      from unnest(array['${a}','${b}','${c}']::uuid[]) cook,
        unnest(array['identity','address','police','photo']) kind;
      insert into public.customer_bookings (id,customer_id,address_id,cook_id,cook_name,party_size,
        schedule_type,subscription_start_date,weekdays,start_time,end_time,assignment_mode)
      values ('${booking}','${customer}','${address}','${a}','Task 15 race',2,'recurring',
        (now() at time zone 'Asia/Kolkata')::date + 50,array[1,2,3,4,5,6,7]::smallint[],'09:00','10:00','choose');
      select set_config('request.jwt.claim.sub','${admin}',true);
      select set_config('rasoigo.occurrence_event_reason','Fixture',true);
      insert into public.booking_occurrences (id,booking_id,service_date,start_time,end_time,status,assigned_cook_id)
      values ('${occurrence}','${booking}',(now() at time zone 'Asia/Kolkata')::date + 40,'09:00','10:00','scheduled','${a}');
      insert into public.booking_occurrences (id,booking_id,service_date,start_time,end_time)
      values ('${unassigned}','${booking}',(now() at time zone 'Asia/Kolkata')::date + 41,'09:00','10:00');
      insert into public.customer_bookings (id,customer_id,address_id,cook_id,cook_name,party_size,
        schedule_type,subscription_start_date,weekdays,start_time,end_time,assignment_mode)
      select id,'${customer}','${address}','${a}','Task 15 race',2,'recurring',
        (now() at time zone 'Asia/Kolkata')::date + 42,
        array[1,2,3,4,5,6,7]::smallint[],'09:00','10:00','choose'
      from unnest(array['${firstBooking}','${secondBooking}']::uuid[]) id;
      insert into public.booking_occurrences (id,booking_id,service_date,start_time,end_time)
      values
        ('${firstVisit}','${firstBooking}',(now() at time zone 'Asia/Kolkata')::date + 42,'09:00','10:00'),
        ('${secondVisit}','${secondBooking}',(now() at time zone 'Asia/Kolkata')::date + 42,'09:00','10:00');
      commit;
    `);
    inserted = true;
    const operation = (
      cook,
    ) => `select public.reassign_assigned_booking_occurrence(
      '${booking}','${occurrence}',(now() at time zone 'Asia/Kolkata')::date + 40,
      '${a}','${cook}','${admin}','Race coverage')`;
    const first = concurrent(
      `begin; set local role service_role; ${operation(b)}; select pg_sleep(2); commit;`,
      "task15-first",
    );
    await waitFor("task15-first", "wait_event='PgSleep'");
    const second = concurrent(
      `begin; set local role service_role; ${operation(c)}; commit;`,
      "task15-second",
    );
    await waitFor("task15-second", "wait_event_type='Lock'");
    const [winner, loser] = await Promise.all([first, second]);
    assert.equal(winner.status, 0, winner.stderr);
    assert.notEqual(loser.status, 0);
    assert.match(loser.stderr, /assignment changed/);
    assert.equal(
      query(
        `select assigned_cook_id from public.booking_occurrences where id='${occurrence}'`,
      ),
      b,
    );
    assert.equal(
      query(
        `select count(*) from public.booking_occurrence_assignment_events where occurrence_id='${occurrence}' and reason='Race coverage'`,
      ),
      "1",
    );
    const assign = (cook) => `select public.assign_booking_occurrence(
      '${booking}','${unassigned}',(now() at time zone 'Asia/Kolkata')::date + 41,
      '${cook}','${admin}','Initial coverage')`;
    const initial = concurrent(
      `begin; set local role service_role; ${assign(a)}; select pg_sleep(2); commit;`,
      "task15-initial",
    );
    await waitFor("task15-initial", "wait_event='PgSleep'");
    const competing = concurrent(
      `begin; set local role service_role; ${assign(c)}; commit;`,
      "task15-competing",
    );
    await waitFor("task15-competing", "wait_event_type='Lock'");
    const [assigned, rejected] = await Promise.all([initial, competing]);
    assert.equal(assigned.status, 0, assigned.stderr);
    assert.notEqual(rejected.status, 0);
    assert.match(rejected.stderr, /already assigned or unavailable/);
    assert.equal(
      query(
        `select count(*) from public.booking_occurrence_assignment_events where occurrence_id='${unassigned}' and reason='Initial coverage'`,
      ),
      "1",
    );
    const assignCrossBooking = (parent, visit) => `select public.assign_booking_occurrence(
      '${parent}','${visit}',(now() at time zone 'Asia/Kolkata')::date + 42,
      '${a}','${admin}','Cross-booking race')`;
    const crossFirst = concurrent(
      `begin; set local role service_role; ${assignCrossBooking(firstBooking, firstVisit)}; select pg_sleep(2); commit;`,
      "task15a-cross-first",
    );
    await waitFor("task15a-cross-first", "wait_event='PgSleep'");
    const crossSecond = concurrent(
      `begin; set local role service_role; ${assignCrossBooking(secondBooking, secondVisit)}; commit;`,
      "task15a-cross-second",
    );
    await waitFor("task15a-cross-second", "wait_event_type='Lock'");
    const [crossWinner, crossLoser] = await Promise.all([crossFirst, crossSecond]);
    assert.equal(crossWinner.status, 0, crossWinner.stderr);
    assert.notEqual(crossLoser.status, 0);
    assert.match(crossLoser.stderr, /not eligible or available/);
    assert.equal(
      query(`select count(*) from public.booking_occurrences
        where id in ('${firstVisit}','${secondVisit}') and assigned_cook_id='${a}'`),
      "1",
    );
    assert.equal(
      query(`select count(*) from public.booking_occurrence_assignment_events
        where occurrence_id in ('${firstVisit}','${secondVisit}') and reason='Cross-booking race'`),
      "1",
    );
  } finally {
    if (inserted)
      query(`
      begin;
      alter table public.booking_occurrence_assignment_events disable trigger occurrence_assignment_events_immutable;
      delete from public.booking_occurrence_assignment_events where occurrence_id in ('${occurrence}','${unassigned}','${firstVisit}','${secondVisit}');
      alter table public.booking_occurrence_assignment_events enable trigger occurrence_assignment_events_immutable;
      delete from public.booking_occurrences where id in ('${occurrence}','${unassigned}','${firstVisit}','${secondVisit}');
      delete from public.customer_bookings where id in ('${booking}','${firstBooking}','${secondBooking}');
      delete from public.customer_addresses where id='${address}';
      delete from public.cook_documents where cook_id in ('${a}','${b}','${c}');
      delete from public.cook_profiles where id in ('${a}','${b}','${c}')
        or id in (select ('c1520000-0000-4000-8000-' || lpad(n::text,12,'0'))::uuid from generate_series(1,10) n);
      delete from auth.users where id in ('${customer}','${admin}','${a}','${b}','${c}');
      delete from public.service_areas where id='${area}';
      commit;
    `);
  }
});
