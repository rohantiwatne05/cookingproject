import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";

const container = process.env.RASOIGO_DISPOSABLE_DB_CONTAINER;
const booking = "a6000000-0000-4000-8000-000000000007";
const otherBooking = "a6000000-0000-4000-8000-000000000008";
const cook = "a6000000-0000-4000-8000-000000000005";
const cleanup = `
  delete from public.booking_visits where occurrence_id in
    (select id from public.booking_occurrences where booking_id in ('${booking}','${otherBooking}'));
  alter table public.booking_occurrence_assignment_events disable trigger occurrence_assignment_events_immutable;
  delete from public.booking_occurrence_assignment_events where occurrence_id in
    (select id from public.booking_occurrences where booking_id in ('${booking}','${otherBooking}'));
  alter table public.booking_occurrence_assignment_events enable trigger occurrence_assignment_events_immutable;
  delete from public.booking_occurrences where booking_id in ('${booking}','${otherBooking}');
  delete from public.booking_visits where booking_id in ('${booking}','${otherBooking}');
  delete from public.customer_bookings where id in ('${booking}','${otherBooking}');
  delete from public.cook_profiles where id in ('${cook}','a6000000-0000-4000-8000-000000000006');
  delete from auth.users where id in ('a6000000-0000-4000-8000-000000000001','a6000000-0000-4000-8000-000000000002');
  delete from public.service_areas where id = 'a6000000-0000-4000-8000-000000000003';
`;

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
  const result = spawnSync("docker", command(sql, "identity-race-query"), {
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

function runAsync(sql, name) {
  const child = spawn("docker", command(sql, name));
  let stderr = "";
  child.stderr.setEncoding("utf8").on("data", (chunk) => (stderr += chunk));
  child.stdout.resume();
  return new Promise((resolve, reject) => {
    child.on("error", reject);
    child.on("close", (status) => resolve({ status, stderr }));
  });
}

async function waitForSleep(name) {
  const deadline = Date.now() + 8_000;
  while (Date.now() < deadline) {
    if (
      query(
        `select exists (select 1 from pg_stat_activity where application_name = '${name}' and wait_event = 'PgSleep')`,
      ) === "t"
    )
      return;
    await delay(100);
  }
  throw new Error(`Concurrent session ${name} did not reach its lock hold`);
}

test("overlapping occurrence records are serialized for booking and cook", async () => {
  assert.match(
    container ?? "",
    /^supabase_db_rasoigo_identity_[a-zA-Z0-9_-]+$/,
  );
  assert.equal(
    query("select current_setting('rasoigo.disposable_test', true)"),
    "phase3-occurrences",
  );
  const fixture = readFileSync(
    "supabase/tests/booking_occurrence_identity.test.sql",
    "utf8",
  ).split("select is((select count(distinct id)")[0];
  query(cleanup);
  query(`${fixture}\ncommit;`);
  try {
    const first = runAsync(
      `
      begin;
      insert into public.booking_occurrences (booking_id,service_date,start_time,end_time)
      values ('${booking}','2030-01-02','14:00','15:00');
      select pg_sleep(2);
      commit;
    `,
      "identity-booking-first",
    );
    await waitForSleep("identity-booking-first");
    const second = runAsync(
      `
      insert into public.booking_occurrences (booking_id,service_date,start_time,end_time)
      values ('${booking}','2030-01-02','14:30','15:30');
    `,
      "identity-booking-second",
    );
    const [firstResult, secondResult] = await Promise.all([first, second]);
    assert.equal(firstResult.status, 0, firstResult.stderr);
    assert.notEqual(secondResult.status, 0);
    assert.match(secondResult.stderr, /booking_occurrences_no_booking_overlap/);

    const cookFirst = runAsync(
      `
      begin;
      select set_config('request.jwt.claim.sub','a6000000-0000-4000-8000-000000000002',true);
      select set_config('rasoigo.occurrence_event_reason','Concurrency test',true);
      insert into public.booking_occurrences (booking_id,service_date,start_time,end_time,assigned_cook_id)
      values ('${booking}','2030-01-02','16:00','17:00','${cook}');
      select pg_sleep(2);
      commit;
    `,
      "identity-cook-first",
    );
    await waitForSleep("identity-cook-first");
    const cookSecond = runAsync(
      `
      begin;
      select set_config('request.jwt.claim.sub','a6000000-0000-4000-8000-000000000002',true);
      select set_config('rasoigo.occurrence_event_reason','Concurrency test',true);
      insert into public.booking_occurrences (booking_id,service_date,start_time,end_time,assigned_cook_id)
      values ('${otherBooking}','2030-01-02','16:30','17:30','${cook}');
      commit;
    `,
      "identity-cook-second",
    );
    const [cookFirstResult, cookSecondResult] = await Promise.all([
      cookFirst,
      cookSecond,
    ]);
    assert.equal(cookFirstResult.status, 0, cookFirstResult.stderr);
    assert.notEqual(cookSecondResult.status, 0);
    assert.match(
      cookSecondResult.stderr,
      /booking_occurrences_no_cook_overlap/,
    );
  } finally {
    query(cleanup);
  }
});

test("duplicate occurrence visits are serialized", async () => {
  assert.match(
    container ?? "",
    /^supabase_db_rasoigo_identity_[a-zA-Z0-9_-]+$/,
  );
  assert.equal(
    query("select current_setting('rasoigo.disposable_test', true)"),
    "phase3-occurrences",
  );
  const fixture = readFileSync(
    "supabase/tests/booking_occurrence_identity.test.sql",
    "utf8",
  ).split("select is((select count(distinct id)")[0];
  query(cleanup);
  query(`${fixture}\ncommit;`);
  try {
    const insert = `
      insert into public.booking_visits (occurrence_id, service_date)
      values ('a6000000-0000-4000-8000-000000000009', '2030-01-01');
    `;
    const first = runAsync(
      `begin; ${insert} select pg_sleep(2); commit;`,
      "visit-identity-first",
    );
    await waitForSleep("visit-identity-first");
    const second = runAsync(insert, "visit-identity-second");
    const [firstResult, secondResult] = await Promise.all([first, second]);
    assert.equal(firstResult.status, 0, firstResult.stderr);
    assert.notEqual(secondResult.status, 0);
    assert.match(secondResult.stderr, /booking_visits_occurrence_id_key/);
    assert.equal(
      query(`select count(*) from public.booking_visits where occurrence_id =
      'a6000000-0000-4000-8000-000000000009'`),
      "1",
    );
  } finally {
    query(cleanup);
  }
});
