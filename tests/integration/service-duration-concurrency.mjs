import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";

const container = process.env.RASOIGO_DISPOSABLE_DB_CONTAINER;
const customer = "d6000000-0000-4000-8000-000000000001";
const cook = "d6000000-0000-4000-8000-000000000002";
const admin = "d6000000-0000-4000-8000-000000000003";
const area = "d6000000-0000-4000-8000-000000000004";
const address = "d6000000-0000-4000-8000-000000000005";

function args(sql, name = "duration-test") {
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
  const result = spawnSync("docker", args(sql), { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

function concurrent(sql, name) {
  const child = spawn("docker", args(sql, name));
  let stderr = "";
  child.stderr.setEncoding("utf8").on("data", (chunk) => {
    stderr += chunk;
  });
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

test("optional-duration booking serializes against booking and settings changes", async () => {
  assert.match(
    container ?? "",
    /^supabase_db_rasoigo_duration_[a-zA-Z0-9_-]+$/,
  );
  assert.equal(
    query("select current_setting('rasoigo.disposable_test', true)"),
    "phase2b-duration",
  );
  const cleanup = `
    update public.service_duration_options set enabled = false, updated_by = null where minutes in (90,105,120);
    delete from public.customer_bookings where customer_id = '${customer}';
    delete from public.cook_documents where cook_id = '${cook}';
    delete from public.cook_profiles where id = '${cook}' or (display_name like 'Duration Race Helper %' and service_postal_codes = array['454541']);
    delete from auth.users where id in ('${customer}','${cook}','${admin}');
    delete from public.service_areas where id = '${area}';
  `;
  query(cleanup);
  try {
    query(`
      insert into auth.users (id,email,raw_user_meta_data) values
        ('${customer}','duration-race-customer@example.test','{"account_type":"customer","full_name":"Duration Race"}'),
        ('${cook}','duration-race-cook@example.test','{}'),
        ('${admin}','duration-race-admin@example.test','{}');
      insert into public.service_areas (id,name,city,state,postal_codes,is_active)
        values ('${area}','Duration Race','Pune','Maharashtra',array['454541'],true);
      insert into public.customer_addresses (id,user_id,label,address_line_1,city,state,postal_code,service_area_id)
        values ('${address}','${customer}','Home','1 Test Street','Pune','Maharashtra','454541','${area}');
      insert into public.cook_profiles (id,display_name,supported_cuisines,can_cook_non_veg,service_postal_codes,available_weekdays,available_from,available_to,evening_available_from,evening_available_to,is_active)
        values ('${cook}','Duration Race Cook',array['North Indian'],true,array['454541'],array[1,2,3,4,5,6,7]::smallint[],'08:00','12:00','16:00','20:00',true);
      insert into public.cook_profiles (display_name,supported_cuisines,can_cook_non_veg,service_postal_codes,available_weekdays,available_from,available_to,is_active)
        select 'Duration Race Helper ' || n,array['North Indian'],n <= 2,array['454541'],array[1,2,3,4,5,6,7]::smallint[],'08:00','18:00',true from generate_series(1,10) n;
      insert into public.cook_service_areas (cook_id,service_area_id) values ('${cook}','${area}');
      update public.cook_profiles set primary_service_area_id = '${area}' where id = '${cook}';
      insert into public.cook_documents (cook_id,kind,object_path,status)
        select '${cook}',kind,'duration-race/' || kind,'approved' from unnest(array['identity','address','police','photo']) kind;
      update public.service_duration_options set enabled = true where minutes = 105;
    `);
    const bookingSql = (offset, sleep = false) => `
      begin; select set_config('request.jwt.claim.sub','${customer}',true); set local role authenticated;
      select public.create_customer_booking_with_duration('${address}','one_time',
        (now() at time zone 'Asia/Kolkata')::date + ${offset},null,null,'09:00','choose','${cook}',
        array[]::uuid[],array[]::uuid[],2::smallint,105::smallint);
      ${sleep ? "select pg_sleep(4);" : ""} commit;
    `;
    const first = concurrent(bookingSql(5, true), "duration-book-first");
    await waitFor("duration-book-first", "wait_event = 'PgSleep'");
    const second = concurrent(bookingSql(5), "duration-book-second");
    await waitFor("duration-book-second", "wait_event_type = 'Lock'");
    const [firstResult, secondResult] = await Promise.all([first, second]);
    assert.equal(firstResult.status, 0, firstResult.stderr);
    assert.notEqual(secondResult.status, 0);
    assert.match(secondResult.stderr, /no longer available/i);
    assert.equal(
      query(
        `select count(*) from public.customer_bookings where customer_id='${customer}'`,
      ),
      "1",
    );

    const booking = concurrent(bookingSql(6, true), "duration-settings-book");
    await waitFor("duration-settings-book", "wait_event = 'PgSleep'");
    const disable = concurrent(
      `begin; set local role service_role; select public.update_service_duration_options(array[]::smallint[], '${admin}'); commit;`,
      "duration-disable",
    );
    await waitFor("duration-disable", "wait_event_type = 'Lock'");
    const [booked, disabled] = await Promise.all([booking, disable]);
    assert.equal(booked.status, 0, booked.stderr);
    assert.equal(disabled.status, 0, disabled.stderr);
    assert.equal(
      query(
        `select count(*) from public.customer_bookings where customer_id='${customer}' and service_duration_minutes=105`,
      ),
      "2",
    );
    const afterDisable = await concurrent(
      bookingSql(7),
      "duration-disabled-book",
    );
    assert.notEqual(afterDisable.status, 0);
    assert.match(afterDisable.stderr, /duration is not enabled/i);
  } finally {
    query(cleanup);
  }
});
