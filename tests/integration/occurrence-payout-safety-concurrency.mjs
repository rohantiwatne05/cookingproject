import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";

const container = "supabase_db_rasoigo_frontend_disposable_60f7";
const customer = "d1610000-0000-4000-8000-000000000001";
const cook = "d1610000-0000-4000-8000-000000000002";
const admin = "d1610000-0000-4000-8000-000000000003";
const address = "d1610000-0000-4000-8000-000000000004";
const legacyBooking = "d1610000-0000-4000-8000-000000000005";
const legacyVisit = "d1610000-0000-4000-8000-000000000006";
const booking = "d1610000-0000-4000-8000-000000000007";
const occurrence = "d1610000-0000-4000-8000-000000000008";
const visit = "d1610000-0000-4000-8000-000000000009";

function args(sql, name) {
  return [
    "exec", "-i", "-e", `PGAPPNAME=${name}`, container,
    "psql", "-X", "-U", "supabase_admin", "-d", "postgres", "-At",
    "-v", "ON_ERROR_STOP=1", "-c", sql,
  ];
}

function query(sql) {
  const result = spawnSync("docker", args(sql, "task16-query"), { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

function concurrent(sql, name) {
  const child = spawn("docker", args(sql, name));
  let stderr = "";
  child.stderr.setEncoding("utf8").on("data", (chunk) => { stderr += chunk; });
  child.stdout.resume();
  return new Promise((resolve, reject) => {
    child.on("error", reject);
    child.on("close", (status) => resolve({ status, stderr }));
  });
}

async function waitFor(name, condition) {
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    if (query(`select exists(select 1 from pg_stat_activity where application_name='${name}' and ${condition})`) === "t") return;
    await delay(50);
  }
  throw new Error(`Concurrent session ${name} did not reach the expected state`);
}

test("legacy payout races serialize and blocked occurrence payouts never create records", async () => {
  const identity = spawnSync("docker", [
    "inspect", container, "--format", '{{index .Config.Labels "com.supabase.cli.project"}}',
  ], { encoding: "utf8" });
  assert.equal(identity.status, 0);
  assert.equal(identity.stdout.trim(), "rasoigo_frontend_disposable_60f7");
  assert.equal(query(`select count(*) from auth.users where id in ('${customer}','${cook}','${admin}')`), "0");
  assert.equal(query(`select count(*) from public.customer_bookings where id in ('${legacyBooking}','${booking}')`), "0");
  assert.equal(query(`select count(*) from public.booking_occurrences where id='${occurrence}'`), "0");
  assert.equal(query(`select count(*) from public.booking_visits where id in ('${legacyVisit}','${visit}')`), "0");
  assert.equal(query(`select linked_visits_from < clock_timestamp()-interval '2 seconds' from public.cook_payout_visit_policy`), "t");
  let inserted = false;
  try {
    query(`
      begin;
      insert into auth.users (id,email,raw_user_meta_data) values
        ('${customer}','task16-race-customer@example.test','{"account_type":"customer","full_name":"Test"}'),
        ('${cook}','task16-race-cook@example.test','{}'),
        ('${admin}','task16-race-admin@example.test','{}');
      insert into public.customer_addresses (id,user_id,label,address_line_1,city,state,postal_code)
      values ('${address}','${customer}','Home','Test street','Pune','Maharashtra','411001');
      insert into public.cook_profiles
        (id,display_name,supported_cuisines,service_postal_codes,available_weekdays,available_from,available_to,is_active)
      values ('${cook}','Race cook',array['North Indian'],array['411001'],
        array[1,2,3,4,5,6,7]::smallint[],'00:00','23:59',true);
      insert into public.customer_bookings
        (id,customer_id,address_id,cook_id,cook_name,party_size,schedule_type,
         subscription_start_date,weekdays,start_time,end_time,assignment_mode)
      select id,'${customer}','${address}','${cook}','Race cook',2,'recurring',
        (clock_timestamp() at time zone 'Asia/Kolkata')::date - 1,
        array[1,2,3,4,5,6,7]::smallint[],'09:00','10:00','choose'
      from unnest(array['${legacyBooking}','${booking}']::uuid[]) id;
      insert into public.booking_visits (id,booking_id,service_date,started_at,completed_at,completed_by_cook_id)
      values ('${legacyVisit}','${legacyBooking}',(clock_timestamp() at time zone 'Asia/Kolkata')::date,
        clock_timestamp()-interval '2 seconds',clock_timestamp()-interval '1 second','${cook}');
      select set_config('request.jwt.claim.sub','${admin}',true);
      select set_config('rasoigo.occurrence_event_reason','Fixture',true);
      insert into public.booking_occurrences (id,booking_id,service_date,start_time,end_time,status,assigned_cook_id)
      values ('${occurrence}','${booking}',(clock_timestamp() at time zone 'Asia/Kolkata')::date,
        '09:00','10:00','completed','${cook}');
      insert into public.booking_visits
        (id,occurrence_id,service_date,execution_status,execution_cook_id,arrived_at,arrived_by,
         verified_at,verified_by,started_at,started_by,completed_at,completed_by_cook_id)
      values ('${visit}','${occurrence}',(clock_timestamp() at time zone 'Asia/Kolkata')::date,
        'completed','${cook}',clock_timestamp()-interval '5 seconds','${cook}',
        clock_timestamp()-interval '4 seconds','${customer}',clock_timestamp()-interval '3 seconds','${cook}',
        clock_timestamp()-interval '1 second','${cook}');
      commit;
    `);
    inserted = true;
    const payout = (id) => `select public.record_confirmed_cook_payout_for_visits(
      '${cook}',100,'Task16 race','Bank reference','${admin}',array['${id}']::uuid[],true)`;
    const first = concurrent(`begin; set local role service_role; ${payout(legacyVisit)}; select pg_sleep(2); commit;`, "task16-payout-first");
    await waitFor("task16-payout-first", "wait_event='PgSleep'");
    const second = concurrent(`begin; set local role service_role; ${payout(legacyVisit)}; commit;`, "task16-payout-second");
    await waitFor("task16-payout-second", "wait_event_type='Lock'");
    const [winner, loser] = await Promise.all([first, second]);
    assert.equal(winner.status, 0, winner.stderr);
    assert.notEqual(loser.status, 0);
    assert.match(loser.stderr, /duplicate key|cannot be included/);
    const blocked = await Promise.all([
      concurrent(`set role service_role; ${payout(visit)};`, "task16-blocked-first"),
      concurrent(`set role service_role; ${payout(visit)};`, "task16-blocked-second"),
    ]);
    for (const result of blocked) {
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, /cannot be included/);
    }
    assert.equal(query(`select count(*) from public.cook_payout_visits where visit_id='${legacyVisit}'`), "1");
    assert.equal(query(`select count(*) from public.cook_payout_visits where visit_id='${visit}'`), "0");
    assert.equal(query(`select count(*) from public.cook_payouts where cook_id='${cook}' and period_label='Task16 race'`), "1");
  } finally {
    if (inserted) query(`
      begin;
      delete from public.cook_payout_visits where visit_id='${legacyVisit}';
      delete from public.cook_payouts where cook_id='${cook}' and period_label='Task16 race';
      delete from public.booking_visits where id in ('${legacyVisit}','${visit}');
      alter table public.booking_occurrence_assignment_events disable trigger occurrence_assignment_events_immutable;
      delete from public.booking_occurrence_assignment_events where occurrence_id='${occurrence}';
      alter table public.booking_occurrence_assignment_events enable trigger occurrence_assignment_events_immutable;
      delete from public.booking_occurrences where id='${occurrence}';
      delete from public.customer_bookings where id in ('${legacyBooking}','${booking}');
      delete from public.customer_addresses where id='${address}';
      delete from public.cook_profiles where id='${cook}';
      delete from auth.users where id in ('${customer}','${cook}','${admin}');
      commit;
    `);
  }
});
