import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";

const container = "supabase_db_rasoigo_frontend_disposable_60f7";
const customer = "b2000000-0000-4000-8000-000000000001";
const cook = "b2000000-0000-4000-8000-000000000002";
const admin = "b2000000-0000-4000-8000-000000000003";
const address = "b2000000-0000-4000-8000-000000000004";
const booking = "b2000000-0000-4000-8000-000000000005";
const first = "b2000000-0000-4000-8000-000000000006";
const second = "b2000000-0000-4000-8000-000000000007";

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
  const result = spawnSync("docker", args(sql, "execution-race-query"), {
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}
function concurrent(sql, name) {
  const child = spawn("docker", args(sql, name));
  let output = "";
  let error = "";
  child.stdout.on("data", (chunk) => {
    output += chunk;
  });
  child.stderr.on("data", (chunk) => {
    error += chunk;
  });
  return new Promise((resolve, reject) => {
    child.on("error", reject);
    child.on("close", (status) => resolve({ status, output, error }));
  });
}
async function waitForLock(name) {
  const until = Date.now() + 8000;
  while (Date.now() < until) {
    if (
      query(
        `select exists(select 1 from pg_stat_activity where application_name='${name}' and wait_event='PgSleep')`,
      ) === "t"
    )
      return;
    await delay(50);
  }
  throw new Error("The first transaction did not acquire its lock.");
}

test("arrival retries serialize and cancellation cannot race an arrival", async () => {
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
      `select count(*) from auth.users where id in ('${customer}','${cook}','${admin}')`,
    ),
    "0",
  );
  assert.equal(
    query(
      `select count(*) from public.customer_bookings where id='${booking}'`,
    ),
    "0",
  );
  assert.equal(
    query(
      `select count(*) from public.booking_occurrences where id in ('${first}','${second}')`,
    ),
    "0",
  );
  const cleanup = `
    alter table public.booking_occurrence_execution_events disable trigger occurrence_execution_events_immutable;
    delete from public.booking_occurrence_execution_events where occurrence_id in ('${first}','${second}');
    alter table public.booking_occurrence_execution_events enable trigger occurrence_execution_events_immutable;
    delete from public.booking_visits where occurrence_id in ('${first}','${second}');
    alter table public.booking_occurrence_assignment_events disable trigger occurrence_assignment_events_immutable;
    delete from public.booking_occurrence_assignment_events where occurrence_id in ('${first}','${second}');
    alter table public.booking_occurrence_assignment_events enable trigger occurrence_assignment_events_immutable;
    delete from public.booking_occurrences where id in ('${first}','${second}');
    delete from public.customer_bookings where id='${booking}';
    delete from public.customer_addresses where id='${address}';
    delete from public.cook_profiles where id='${cook}';
    delete from auth.users where id in ('${customer}','${cook}','${admin}');
  `;
  let inserted = false;
  try {
    query(`
      insert into auth.users (id,email,raw_user_meta_data) values
        ('${customer}','execution-race-customer@example.test','{"account_type":"customer","full_name":"Test"}'),
        ('${cook}','execution-race-cook@example.test','{}'),
        ('${admin}','execution-race-admin@example.test','{}');
      insert into public.cook_profiles (id,display_name,supported_cuisines,service_postal_codes,available_weekdays,available_from,available_to,is_active)
        values ('${cook}','Test',array['North Indian'],array['411001'],array[1,2,3,4,5,6,7]::smallint[],'00:00','23:59',true);
      insert into public.customer_addresses (id,user_id,label,address_line_1,city,state,postal_code)
        values ('${address}','${customer}','Home','Test street','Pune','Maharashtra','411001');
      insert into public.customer_bookings (id,customer_id,address_id,cook_id,cook_name,party_size,schedule_type,subscription_start_date,weekdays,start_time,end_time,assignment_mode)
        values ('${booking}','${customer}','${address}','${cook}','Test',2,'recurring',
          (statement_timestamp() at time zone 'Asia/Kolkata')::date - 1,
          array[1,2,3,4,5,6,7]::smallint[],'00:00','01:00','choose');
      select set_config('request.jwt.claim.sub','${admin}',false);
      select set_config('rasoigo.occurrence_event_reason','Fixture',false);
      insert into public.booking_occurrences (id,booking_id,service_date,start_time,end_time,status,assigned_cook_id) values
        ('${first}','${booking}',(statement_timestamp() at time zone 'Asia/Kolkata')::date,'00:00','01:00','scheduled','${cook}'),
        ('${second}','${booking}',(statement_timestamp() at time zone 'Asia/Kolkata')::date,'02:00','03:00','scheduled','${cook}');
    `);
    inserted = true;
    const firstArrival = concurrent(
      `begin; set local role authenticated;
      select set_config('request.jwt.claim.sub','${cook}',true);
      select public.transition_occurrence_visit('${first}','arrive');
      select pg_sleep(1); commit;`,
      "execution-race-first",
    );
    await waitForLock("execution-race-first");
    const retry = concurrent(
      `begin; set local role authenticated;
      select set_config('request.jwt.claim.sub','${cook}',true);
      select public.transition_occurrence_visit('${first}','arrive'); commit;`,
      "execution-race-retry",
    );
    const [left, right] = await Promise.all([firstArrival, retry]);
    assert.equal(left.status, 0, left.error);
    assert.equal(right.status, 0, right.error);
    assert.equal(
      query(
        `select count(*) from public.booking_visits where occurrence_id='${first}'`,
      ),
      "1",
    );
    assert.equal(
      query(
        `select count(*) from public.booking_occurrence_execution_events where occurrence_id='${first}'`,
      ),
      "1",
    );

    const arrival = concurrent(
      `begin; set local role authenticated;
      select set_config('request.jwt.claim.sub','${cook}',true);
      select public.transition_occurrence_visit('${second}','arrive');
      select pg_sleep(1); commit;`,
      "execution-race-arrival",
    );
    await waitForLock("execution-race-arrival");
    const cancellation = concurrent(
      `begin; set local role authenticated;
      select set_config('request.jwt.claim.sub','${customer}',true);
      select public.transition_occurrence_visit('${second}','cancel','Customer request'); commit;`,
      "execution-race-cancel",
    );
    const [arrived, cancelled] = await Promise.all([arrival, cancellation]);
    assert.equal(arrived.status, 0, arrived.error);
    assert.notEqual(cancelled.status, 0);
    assert.match(cancelled.error, /Contact an admin to cancel an active visit/);
    assert.equal(
      query(
        `select execution_status from public.booking_visits where occurrence_id='${second}'`,
      ),
      "arrived",
    );
  } finally {
    if (inserted) query(cleanup);
  }
});
