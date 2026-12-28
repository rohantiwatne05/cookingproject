import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";

const container = process.env.RASOIGO_DISPOSABLE_DB_CONTAINER;
const customer = "f2000000-0000-4000-8000-000000000001";
const admin = "f2000000-0000-4000-8000-000000000002";
const areaA = "f2000000-0000-4000-8000-000000000003";
const areaB = "f2000000-0000-4000-8000-000000000004";
const addressA = "f2000000-0000-4000-8000-000000000005";
const addressB = "f2000000-0000-4000-8000-000000000006";
const cook = "f2000000-0000-4000-8000-000000000007";

function command(sql, applicationName = "travel-race") {
  return [
    "exec",
    "-i",
    "-e",
    `PGAPPNAME=${applicationName}`,
    container,
    "psql",
    "-X",
    "-U",
    "postgres",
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
  const result = spawnSync("docker", command(sql), { encoding: "utf8" });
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

test("concurrent adjacent assignments cannot bypass travel feasibility", async () => {
  assert.match(container ?? "", /^supabase_db_rasoigo_travel_[a-zA-Z0-9_-]+$/);
  assert.equal(
    query("select current_setting('rasoigo.disposable_test', true)"),
    "phase2-travel",
  );
  const cleanup = `
    delete from public.customer_bookings where customer_id = '${customer}';
    delete from public.locality_travel_times where from_service_area_id in ('${areaA}','${areaB}') or to_service_area_id in ('${areaA}','${areaB}');
    delete from public.cook_documents where cook_id = '${cook}';
    delete from public.cook_profiles where id = '${cook}' or (display_name like 'Travel Race Helper %' and service_postal_codes = array['454532']);
    delete from auth.users where id in ('${customer}','${admin}');
    delete from public.service_areas where id in ('${areaA}','${areaB}');
  `;
  query(cleanup);
  try {
    query(`
      insert into auth.users (id, email, raw_user_meta_data) values
        ('${customer}', 'travel-race-customer@example.test', '{"account_type":"customer","full_name":"Travel Race"}'),
        ('${admin}', 'travel-race-admin@example.test', '{}');
      insert into public.service_areas (id, name, city, state, postal_codes, is_active) values
        ('${areaA}', 'Travel Race A', 'Pune', 'Maharashtra', array['454532'], true),
        ('${areaB}', 'Travel Race B', 'Pune', 'Maharashtra', array['454532'], true);
      insert into public.customer_addresses (id, user_id, label, address_line_1, city, state, postal_code, service_area_id) values
        ('${addressA}', '${customer}', 'Home', '1 Test Street', 'Pune', 'Maharashtra', '454532', '${areaA}'),
        ('${addressB}', '${customer}', 'Work', '2 Test Street', 'Pune', 'Maharashtra', '454532', '${areaB}');
      insert into public.cook_profiles (id, display_name, supported_cuisines, can_cook_non_veg,
        service_postal_codes, available_weekdays, available_from, available_to,
        evening_available_from, evening_available_to, is_active)
      values ('${cook}', 'Travel Race Cook', array['North Indian'], true, array['454532'],
        array[1,2,3,4,5,6,7]::smallint[], '08:00', '12:00', '16:00', '20:00', true);
      insert into public.cook_service_areas (cook_id, service_area_id) values ('${cook}', '${areaA}'), ('${cook}', '${areaB}');
      update public.cook_profiles set primary_service_area_id = '${areaA}' where id = '${cook}';
      insert into public.cook_documents (cook_id, kind, object_path, status)
      select '${cook}', kind, '${cook}/' || kind, 'approved' from unnest(array['identity','address','police','photo']) kind;
      insert into public.cook_profiles (display_name, supported_cuisines, can_cook_non_veg, service_postal_codes,
        available_weekdays, available_from, available_to, is_active)
      select 'Travel Race Helper ' || n, array['North Indian'], n <= 2, array['454532'],
        array[1,2,3,4,5,6,7]::smallint[], '08:00', '18:00', true from generate_series(1,10) n;
      insert into public.locality_travel_times (from_service_area_id, to_service_area_id, travel_minutes, updated_by)
      values ('${areaA}', '${areaB}', 30, '${admin}');
    `);
    const first = runAsync(
      `
      begin;
      select set_config('request.jwt.claim.sub', '${customer}', true);
      set local role authenticated;
      select public.create_customer_booking_with_menu_and_party_size(
        '${addressA}', 'one_time', (now() at time zone 'Asia/Kolkata')::date + 5,
        null, null, '09:00', 'choose', '${cook}', array[]::uuid[], array[]::uuid[], 1::smallint);
      select pg_sleep(10);
      commit;
    `,
      "travel-first-booking",
    );
    await waitForActivity("travel-first-booking", "wait_event = 'PgSleep'");
    const second = runAsync(
      `
      begin;
      select set_config('request.jwt.claim.sub', '${customer}', true);
      set local role authenticated;
      select public.create_customer_booking_with_menu_and_party_size(
        '${addressB}', 'one_time', (now() at time zone 'Asia/Kolkata')::date + 5,
        null, null, '10:15', 'auto', null, array[]::uuid[], array[]::uuid[], 1::smallint);
      commit;
    `,
      "travel-second-booking",
    );
    await waitForActivity("travel-second-booking", "wait_event_type = 'Lock'");
    const changeRoute = runAsync(
      `
      begin;
      set local role service_role;
      select public.update_locality_travel_time('${areaA}', '${areaB}', 5, '${admin}');
      commit;
    `,
      "travel-route-update",
    );
    await waitForActivity("travel-route-update", "wait_event_type = 'Lock'");
    const [booked, rejected, changed] = await Promise.all([
      first,
      second,
      changeRoute,
    ]);
    assert.equal(booked.status, 0, booked.stderr);
    assert.notEqual(rejected.status, 0);
    assert.match(rejected.stderr, /No cook is available/);
    assert.equal(changed.status, 0, changed.stderr);
    assert.equal(
      query(
        `select count(*) from public.customer_bookings where customer_id = '${customer}' and status = 'confirmed'`,
      ),
      "1",
    );
  } finally {
    query(cleanup);
  }
});
