import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";

const container = process.env.RASOIGO_DISPOSABLE_DB_CONTAINER;
const customer = "e7000000-0000-4000-8000-000000000001";
const address = "e7000000-0000-4000-8000-000000000002";
const cook = "e7000000-0000-4000-8000-000000000003";
const booking = "e7000000-0000-4000-8000-000000000004";
const locality = "e7000000-0000-4000-8000-000000000005";

function command(sql, applicationName = "phase2b-test") {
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

function runAsync(sql, applicationName) {
  const child = spawn("docker", command(sql, applicationName));
  let stdout = "";
  let stderr = "";
  child.stdout.setEncoding("utf8").on("data", (chunk) => {
    stdout += chunk;
  });
  child.stderr.setEncoding("utf8").on("data", (chunk) => {
    stderr += chunk;
  });
  return new Promise((resolve, reject) => {
    child.on("error", reject);
    child.on("close", (status) => resolve({ status, stdout, stderr }));
  });
}

async function waitForActivity(applicationName, condition) {
  const deadline = Date.now() + 8_000;
  while (Date.now() < deadline) {
    if (
      query(`select exists (
      select 1 from pg_stat_activity
      where application_name = '${applicationName}' and ${condition}
    )`) === "t"
    )
      return;
    await delay(100);
  }
  throw new Error(
    `Concurrent session ${applicationName} did not reach the expected state`,
  );
}

test("automatic rescheduling rechecks the cook after a concurrent booking commits", async () => {
  assert.match(container ?? "", /^supabase_db_[a-zA-Z0-9_-]+$/);
  assert.equal(
    query("select current_setting('rasoigo.disposable_test', true)"),
    "phase2b-reschedule",
    "Mark the disposable database before running this test",
  );

  const cleanup = `
    delete from public.customer_bookings where customer_id = '${customer}';
    delete from public.cook_documents where cook_id = '${cook}';
    delete from public.cook_profiles where id = '${cook}'
      or (display_name like 'Concurrency Helper %' and service_postal_codes = array['454545']);
    delete from auth.users where id = '${customer}';
    delete from public.service_areas where id = '${locality}';
  `;
  query(cleanup);
  try {
    query(`
      insert into auth.users (id, email, raw_user_meta_data)
      values ('${customer}', 'concurrency-test@example.test',
        '{"account_type":"customer","full_name":"Concurrency Test"}');
      insert into public.service_areas (id, name, city, state, postal_codes, is_active)
      values ('${locality}', 'Concurrency Test Locality', 'Pune', 'Maharashtra', array['454545'], true);
      insert into public.customer_addresses
        (id, user_id, label, address_line_1, city, state, postal_code, service_area_id)
      values ('${address}', '${customer}', 'Home', '1 Test Street', 'Pune', 'Maharashtra',
        '454545', '${locality}');
      insert into public.cook_profiles
        (id, display_name, supported_cuisines, can_cook_non_veg, service_postal_codes,
         available_weekdays, available_from, available_to,
         evening_available_from, evening_available_to, is_active)
      values ('${cook}', 'Concurrency Cook', array['North Indian'], true, array['454545'],
        array[1,2,3,4,5,6,7]::smallint[], '08:00', '12:00', '16:00', '20:00', true);
      insert into public.cook_service_areas (cook_id, service_area_id) values ('${cook}', '${locality}');
      update public.cook_profiles set primary_service_area_id = '${locality}' where id = '${cook}';
      insert into public.cook_documents (cook_id, kind, object_path, status)
      select '${cook}', kind, '${cook}/' || kind, 'approved'
      from unnest(array['identity','address','police','photo']) kind;
      insert into public.cook_profiles
        (display_name, supported_cuisines, can_cook_non_veg, service_postal_codes,
         available_weekdays, available_from, available_to, is_active)
      select 'Concurrency Helper ' || n, array['North Indian'], n <= 2, array['454545'],
        array[1,2,3,4,5,6,7]::smallint[], '08:00', '18:00', true
      from generate_series(1, 10) n;
      insert into public.customer_bookings
        (id, customer_id, address_id, cook_id, cook_name, party_size, schedule_type,
         service_date, start_time, end_time, assignment_mode)
      values ('${booking}', '${customer}', '${address}', '${cook}', 'Concurrency Cook', 1,
        'one_time', (now() at time zone 'Asia/Kolkata')::date + 5, '08:00', '09:00', 'choose');
    `);

    const creation = runAsync(
      `
      begin;
      select set_config('request.jwt.claim.sub', '${customer}', true);
      set local role authenticated;
      select public.create_customer_booking_with_menu_and_party_size(
        '${address}', 'one_time', (now() at time zone 'Asia/Kolkata')::date + 5,
        null, null, '10:00', 'choose', '${cook}', array[]::uuid[], array[]::uuid[], 1::smallint
      );
      select pg_sleep(10);
      commit;
    `,
      "phase2b-create-race",
    );

    await waitForActivity("phase2b-create-race", "wait_event = 'PgSleep'");
    const reschedule = runAsync(
      `
      begin;
      select set_config('request.jwt.claim.sub', '${customer}', true);
      set local role authenticated;
      select public.reschedule_customer_booking(
        '${booking}', 'one_time', (now() at time zone 'Asia/Kolkata')::date + 5,
        null, null, '10:00', 'auto', null
      );
      commit;
    `,
      "phase2b-reschedule-race",
    );
    await waitForActivity(
      "phase2b-reschedule-race",
      "wait_event_type = 'Lock'",
    );

    const [created, rescheduled] = await Promise.all([creation, reschedule]);
    assert.equal(created.status, 0, created.stderr);
    assert.notEqual(rescheduled.status, 0);
    assert.match(
      rescheduled.stderr,
      /No cook is available for the selected time/,
    );
    assert.equal(
      query(`select count(*) from public.customer_bookings
      where cook_id = '${cook}' and status = 'confirmed'
        and service_date = (now() at time zone 'Asia/Kolkata')::date + 5
        and start_time = '10:00'`),
      "1",
    );
    assert.equal(
      query(
        `select start_time from public.customer_bookings where id = '${booking}'`,
      ),
      "08:00:00",
    );
  } finally {
    query(cleanup);
  }
});
