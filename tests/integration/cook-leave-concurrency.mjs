import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";

const container = process.env.RASOIGO_DISPOSABLE_DB_CONTAINER;
const customer = "ec000000-0000-4000-8000-000000000001";
const cook = "ec000000-0000-4000-8000-000000000002";
const admin = "ec000000-0000-4000-8000-000000000003";
const area = "ec000000-0000-4000-8000-000000000004";
const address = "ec000000-0000-4000-8000-000000000005";
const first = "ec000000-0000-4000-8000-000000000006";
const second = "ec000000-0000-4000-8000-000000000007";

function args(sql, name = "leave-test") {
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

test("booking and leave approval serialize in both orders", async () => {
  assert.match(container ?? "", /^supabase_db_rasoigo_leave_[a-zA-Z0-9_-]+$/);
  assert.equal(
    query("select current_setting('rasoigo.disposable_test', true)"),
    "phase2b-leave",
  );
  const cleanup = `
    delete from public.cook_leave_audit where leave_id in ('${first}', '${second}');
    delete from public.cook_leave_requests where cook_id = '${cook}';
    delete from public.customer_bookings where customer_id = '${customer}';
    delete from public.cook_documents where cook_id = '${cook}';
    delete from public.cook_profiles where id = '${cook}' or (display_name like 'Leave Race Helper %' and service_postal_codes = array['454547']);
    delete from auth.users where id in ('${customer}', '${cook}', '${admin}');
    delete from public.service_areas where id = '${area}';
  `;
  query(cleanup);
  try {
    query(`
      insert into auth.users (id,email,raw_user_meta_data) values
        ('${customer}','leave-race-customer@example.test','{"account_type":"customer","full_name":"Test Customer"}'),
        ('${cook}','leave-race-cook@example.test','{}'),
        ('${admin}','leave-race-admin@example.test','{}');
      insert into public.service_areas (id,name,city,state,postal_codes,is_active)
        values ('${area}','Leave Race','Pune','Maharashtra',array['454547'],true);
      insert into public.customer_addresses (id,user_id,label,address_line_1,city,state,postal_code,service_area_id)
        values ('${address}','${customer}','Home','1 Test Street','Pune','Maharashtra','454547','${area}');
      insert into public.cook_profiles (id,display_name,supported_cuisines,can_cook_non_veg,service_postal_codes,available_weekdays,available_from,available_to,evening_available_from,evening_available_to,is_active)
        values ('${cook}','Leave Race Cook',array['North Indian'],true,array['454547'],array[1,2,3,4,5,6,7]::smallint[],'08:00','12:00','16:00','20:00',true);
      insert into public.cook_profiles (display_name,supported_cuisines,can_cook_non_veg,service_postal_codes,available_weekdays,available_from,available_to,is_active)
        select 'Leave Race Helper ' || n,array['North Indian'],n <= 2,array['454547'],array[1,2,3,4,5,6,7]::smallint[],'08:00','18:00',true from generate_series(1,10) n;
      insert into public.cook_service_areas (cook_id,service_area_id) values ('${cook}','${area}');
      update public.cook_profiles set primary_service_area_id = '${area}' where id = '${cook}';
      insert into public.cook_documents (cook_id,kind,object_path,status)
        select '${cook}',kind,'leave-race/' || kind,'approved' from unnest(array['identity','address','police','photo']) kind;
      insert into public.cook_leave_requests (id,cook_id,leave_date,start_time,end_time,full_day,reason)
        values ('${first}','${cook}',(now() at time zone 'Asia/Kolkata')::date + 5,'09:00','10:00',false,'Race one'),
               ('${second}','${cook}',(now() at time zone 'Asia/Kolkata')::date + 6,'09:00','10:00',false,'Race two');
    `);
    const approveFirst = concurrent(
      `begin; set local role service_role; select public.review_cook_leave('${first}','${admin}','approved',null); select pg_sleep(4); commit;`,
      "leave-approve-first",
    );
    await waitFor("leave-approve-first", "wait_event = 'PgSleep'");
    const bookingSecond = concurrent(
      `begin; select set_config('request.jwt.claim.sub','${customer}',true); set local role authenticated; select public.create_customer_booking_with_menu_and_party_size('${address}','one_time',(now() at time zone 'Asia/Kolkata')::date + 5,null,null,'09:00','choose','${cook}',array[]::uuid[],array[]::uuid[],1::smallint); commit;`,
      "leave-book-second",
    );
    await waitFor("leave-book-second", "wait_event_type = 'Lock'");
    const [approved, blocked] = await Promise.all([
      approveFirst,
      bookingSecond,
    ]);
    assert.equal(approved.status, 0, approved.stderr);
    assert.notEqual(blocked.status, 0);
    assert.match(blocked.stderr, /no longer available/i);

    const bookingFirst = concurrent(
      `begin; select set_config('request.jwt.claim.sub','${customer}',true); set local role authenticated; select public.create_customer_booking_with_menu_and_party_size('${address}','one_time',(now() at time zone 'Asia/Kolkata')::date + 6,null,null,'09:00','choose','${cook}',array[]::uuid[],array[]::uuid[],1::smallint); select pg_sleep(4); commit;`,
      "leave-book-first",
    );
    await waitFor("leave-book-first", "wait_event = 'PgSleep'");
    const approveSecond = concurrent(
      `begin; set local role service_role; select public.review_cook_leave('${second}','${admin}','approved',null); commit;`,
      "leave-approve-second",
    );
    await waitFor("leave-approve-second", "wait_event_type = 'Lock'");
    const [booked, reviewed] = await Promise.all([bookingFirst, approveSecond]);
    assert.equal(booked.status, 0, booked.stderr);
    assert.equal(reviewed.status, 0, reviewed.stderr);
    assert.equal(
      query(
        `select count(*) from public.admin_leave_conflicts() where leave_id = '${second}'`,
      ),
      "1",
    );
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
