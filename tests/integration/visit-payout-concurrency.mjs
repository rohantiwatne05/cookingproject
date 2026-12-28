import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";

const container = process.env.RASOIGO_DISPOSABLE_DB_CONTAINER;
const customer = "a3000000-0000-4000-8000-000000000001";
const cook = "a3000000-0000-4000-8000-000000000002";
const admin = "a3000000-0000-4000-8000-000000000003";
const address = "a3000000-0000-4000-8000-000000000004";
const booking = "a3000000-0000-4000-8000-000000000005";
const visit = "a3000000-0000-4000-8000-000000000006";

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
  const result = spawnSync("docker", command(sql, "payout-test-query"), {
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

test("concurrent payouts cannot record the same completed visit twice", async () => {
  assert.match(
    container ?? "",
    /^supabase_db_rasoigo_reassign_[a-zA-Z0-9_-]+$/,
  );
  assert.equal(
    query("select current_setting('rasoigo.disposable_test', true)"),
    "phase2-reassign",
  );
  const cleanup = `
    delete from public.cook_payout_visits where visit_id = '${visit}';
    delete from public.cook_payouts where cook_id = '${cook}';
    delete from public.booking_visits where id = '${visit}';
    delete from public.customer_bookings where id = '${booking}';
    delete from public.customer_addresses where id = '${address}';
    delete from public.cook_profiles where id = '${cook}';
    delete from auth.users where id in ('${customer}','${cook}','${admin}');
  `;
  query(cleanup);
  try {
    query(`
      insert into auth.users (id, email, raw_user_meta_data) values
        ('${customer}', 'payout-race-customer@example.test', '{"account_type":"customer","full_name":"Payout Race"}'),
        ('${cook}', 'payout-race-cook@example.test', '{}'),
        ('${admin}', 'payout-race-admin@example.test', '{}');
      insert into public.customer_addresses (id, user_id, label, address_line_1, city, state, postal_code)
      values ('${address}', '${customer}', 'Home', '1 Test Street', 'Pune', 'Maharashtra', '411001');
      insert into public.cook_profiles (id, display_name, supported_cuisines, service_postal_codes,
        available_weekdays, available_from, available_to, is_active)
      values ('${cook}', 'Payout Race Cook', array['North Indian'], array['411001'],
        array[1,2,3,4,5,6,7]::smallint[], '08:00', '20:00', true);
      insert into public.customer_bookings (id, customer_id, address_id, cook_id, cook_name,
        party_size, schedule_type, service_date, start_time, end_time, assignment_mode)
      values ('${booking}', '${customer}', '${address}', '${cook}', 'Payout Race Cook',
        2, 'one_time', current_date, '08:00', '09:00', 'auto');
      update public.cook_payout_visit_policy set linked_visits_from = now() - interval '1 day';
      insert into public.booking_visits (id, booking_id, service_date, started_at, completed_at)
      values ('${visit}', '${booking}', current_date, now() - interval '2 hours', now() - interval '1 hour');
    `);
    const payout = `
      select public.record_confirmed_cook_payout_for_visits('${cook}', 100, 'Race', 'Bank reference',
        '${admin}', array['${visit}']::uuid[], true);
    `;
    const first = runAsync(
      `begin; set local role service_role; ${payout} select pg_sleep(6); commit;`,
      "payout-first",
    );
    await waitForActivity("payout-first", "wait_event = 'PgSleep'");
    const second = runAsync(
      `begin; set local role service_role; ${payout} commit;`,
      "payout-second",
    );
    await waitForActivity("payout-second", "wait_event_type = 'Lock'");
    const [recorded, rejected] = await Promise.all([first, second]);
    assert.equal(recorded.status, 0, recorded.stderr);
    assert.notEqual(rejected.status, 0);
    assert.match(rejected.stderr, /duplicate key|cannot be included/);
    assert.equal(
      query(
        `select count(*) from public.cook_payouts where cook_id = '${cook}'`,
      ),
      "1",
    );
    assert.equal(
      query(
        `select count(*) from public.cook_payout_visits where visit_id = '${visit}'`,
      ),
      "1",
    );
  } finally {
    query(cleanup);
  }
});
