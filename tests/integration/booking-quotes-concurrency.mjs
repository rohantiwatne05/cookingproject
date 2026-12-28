import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";

const container = process.env.RASOIGO_DISPOSABLE_DB_CONTAINER;

function command(sql) {
  return [
    "exec",
    "-i",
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
  const result = spawnSync("docker", command(sql), { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

function runAsync(sql) {
  const child = spawn("docker", command(sql));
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

test("concurrent retries create one booking and one immutable quote", async () => {
  assert.match(container ?? "", /^rasoigo_quote_[a-zA-Z0-9_-]+$/);
  assert.equal(
    query("select current_setting('rasoigo.disposable_test', true)"),
    "booking-quotes",
  );
  const fixture = readFileSync(
    "supabase/tests/booking_quotes.test.sql",
    "utf8",
  ).split("-- Authorization and invariant tests")[0];
  query(`${fixture}\ncommit;`);
  const operation = `
    select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000001',true);
    set local role authenticated;
    select public.create_one_time_booking_with_quote(
      'a1000000-0000-4000-8000-000000000013', 'a1000000-0000-4000-8000-000000000005',
      (now() at time zone 'Asia/Kolkata')::date + 10, '09:00', 'choose',
      'a1000000-0000-4000-8000-000000000002', array['a1000000-0000-4000-8000-000000000007']::uuid[],
      array[]::uuid[], 1::smallint, null, 119, 119);
  `;
  const first = runAsync(`begin; ${operation} select pg_sleep(1); commit;`);
  await delay(150);
  const second = runAsync(`begin; ${operation} commit;`);
  const results = await Promise.all([first, second]);
  for (const result of results) assert.equal(result.status, 0, result.stderr);
  const ids = results.map((result) =>
    result.stdout
      .match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g)
      ?.at(-1),
  );
  assert.ok(ids[0]);
  assert.equal(ids[0], ids[1]);
  assert.equal(query("select count(*) from public.booking_quotes"), "1");
  assert.equal(query("select count(*) from public.customer_bookings"), "1");
});

test("concurrent distinct requests cannot allocate the same cook twice", async () => {
  const operation = (requestId) => `
    select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000001',true);
    set local role authenticated;
    select public.create_one_time_booking_with_quote(
      '${requestId}', 'a1000000-0000-4000-8000-000000000005',
      (now() at time zone 'Asia/Kolkata')::date + 11, '09:00', 'choose',
      'a1000000-0000-4000-8000-000000000002', array['a1000000-0000-4000-8000-000000000007']::uuid[],
      array[]::uuid[], 1::smallint, null, 119, 119);
  `;
  const first = runAsync(`begin; ${operation("a1000000-0000-4000-8000-000000000015")} select pg_sleep(1); commit;`);
  await delay(150);
  const second = runAsync(`begin; ${operation("a1000000-0000-4000-8000-000000000016")} commit;`);
  const results = await Promise.all([first, second]);
  assert.equal(results.filter((result) => result.status === 0).length, 1, JSON.stringify(results));
  assert.match(results.find((result) => result.status !== 0).stderr, /no longer available/);
  assert.equal(query("select count(*) from public.booking_quotes"), "2");
  assert.equal(query("select count(*) from public.customer_bookings"), "2");
});

test("concurrent package price changes reject a stale version", async () => {
  const operation = (price) => `
    set local role service_role;
    select public.update_monthly_package_pricing(
      'monthly_once', ${price}, 30, 26, true, 1,
      'a1000000-0000-4000-8000-000000000001');
  `;
  const first = runAsync(`begin; ${operation(360000)} select pg_sleep(1); commit;`);
  await delay(150);
  const second = runAsync(`begin; ${operation(370000)} commit;`);
  const results = await Promise.all([first, second]);
  assert.equal(results.filter((result) => result.status === 0).length, 1, JSON.stringify(results));
  assert.match(results.find((result) => result.status !== 0).stderr, /Package settings changed/);
  assert.equal(query("select version from public.monthly_package_pricing where frequency = 'monthly_once'"), "2");
  assert.equal(query("select count(*) from public.monthly_package_pricing_audit"), "1");
});
