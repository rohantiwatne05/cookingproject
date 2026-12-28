import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";

const container = process.env.RASOIGO_DISPOSABLE_DB_CONTAINER;
const customer = "b4000000-0000-4000-8000-000000000001";
const cook = "b4000000-0000-4000-8000-000000000002";
const admin = "b4000000-0000-4000-8000-000000000003";
const address = "b4000000-0000-4000-8000-000000000004";
const booking = "b4000000-0000-4000-8000-000000000005";
const visit = "b4000000-0000-4000-8000-000000000006";

function command(sql, name) {
  return [
    "exec",
    "-i",
    "-e",
    `PGAPPNAME=${name}`,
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
  const result = spawnSync("docker", command(sql, "reconciliation-test"), {
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}
function run(sql, name) {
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
async function waitFor(name, condition) {
  const deadline = Date.now() + 8000;
  while (Date.now() < deadline) {
    if (
      query(
        `select exists (select 1 from pg_stat_activity where application_name = '${name}' and ${condition})`,
      ) === "t"
    )
      return;
    await delay(100);
  }
  throw new Error(`Concurrent session ${name} did not reach expected state`);
}

test("conflicting historical reviews serialize without releasing an already-paid visit", async () => {
  assert.equal(container, "supabase_db_rasoigo_revalidation_60f7d96b");
  assert.equal(
    query("select current_setting('rasoigo.disposable_test', true)"),
    "phase2-revalidation",
  );
  const cleanup = `
    delete from public.historical_visit_reconciliations where visit_id='${visit}';
    delete from public.booking_visits where id='${visit}';
    delete from public.customer_bookings where id='${booking}';
    delete from public.customer_addresses where id='${address}';
    delete from public.cook_profiles where id='${cook}';
    delete from auth.users where id in ('${customer}','${cook}','${admin}');
  `;
  query(cleanup);
  try {
    query(`
      insert into auth.users (id,email,raw_user_meta_data) values
        ('${customer}','reconcile-race-customer@example.test','{"account_type":"customer","full_name":"Customer"}'),
        ('${cook}','reconcile-race-cook@example.test','{}'),
        ('${admin}','reconcile-race-admin@example.test','{}');
      insert into public.customer_addresses (id,user_id,label,address_line_1,city,state,postal_code)
      values ('${address}','${customer}','Home','1 Test Street','Pune','Maharashtra','411001');
      insert into public.cook_profiles (id,display_name,supported_cuisines,service_postal_codes,available_weekdays,available_from,available_to,is_active)
      values ('${cook}','Cook',array['North Indian'],array['411001'],array[1,2,3,4,5,6,7]::smallint[],'08:00','20:00',true);
      insert into public.customer_bookings (id,customer_id,address_id,cook_id,cook_name,party_size,schedule_type,service_date,start_time,end_time,assignment_mode)
      values ('${booking}','${customer}','${address}','${cook}','Cook',2,'one_time',current_date,'08:00','09:00','auto');
      insert into public.booking_visits (id,booking_id,service_date,started_at,completed_at)
      values ('${visit}','${booking}',current_date-2,now()-interval '3 days',now()-interval '2 days');
    `);
    const first = run(
      `begin; set local role service_role; select public.reconcile_historical_visit('${visit}','verified_paid','Bank statement review',true,'${admin}'); select pg_sleep(4); commit;`,
      "reconciliation-first",
    );
    await waitFor("reconciliation-first", "wait_event = 'PgSleep'");
    const second = run(
      `begin; set local role service_role; select public.reconcile_historical_visit('${visit}','verified_unpaid','Other statement review',true,'${admin}'); commit;`,
      "reconciliation-second",
    );
    await waitFor("reconciliation-second", "wait_event_type = 'Lock'");
    const [saved, rejected] = await Promise.all([first, second]);
    assert.equal(saved.status, 0, saved.stderr);
    assert.notEqual(rejected.status, 0);
    assert.match(rejected.stderr, /already been paid or reconciled/);
    assert.equal(
      query(
        `select decision from public.historical_visit_reconciliations where visit_id='${visit}'`,
      ),
      "verified_paid",
    );
    assert.equal(
      query(
        `select count(*) from public.unpaid_cook_payout_visits() where visit_id='${visit}'`,
      ),
      "0",
    );
  } finally {
    query(cleanup);
  }
});

test("overlapping scheduled runs do not process the same work concurrently", async () => {
  assert.equal(container, "supabase_db_rasoigo_revalidation_60f7d96b");
  assert.equal(
    query("select current_setting('rasoigo.disposable_test', true)"),
    "phase2-revalidation",
  );
  const first = run(
    "begin; select pg_advisory_xact_lock(20261227,8); select pg_sleep(4); commit;",
    "revalidation-first",
  );
  await waitFor("revalidation-first", "wait_event = 'PgSleep'");
  assert.equal(query("select public.run_recurring_revalidation()"), "0");
  const result = await first;
  assert.equal(result.status, 0, result.stderr);
});
