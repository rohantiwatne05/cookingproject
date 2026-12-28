import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";

const container = process.env.RASOIGO_DISPOSABLE_DB_CONTAINER;
const booking = "a6000000-0000-4000-8000-000000000007";
const customer = "a6000000-0000-4000-8000-000000000001";
const admin = "a6000000-0000-4000-8000-000000000002";
const cook = "a6000000-0000-4000-8000-000000000005";

function command(sql) {
  return spawnSync(
    "docker",
    [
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
    ],
    { encoding: "utf8" },
  );
}

function query(sql) {
  const result = command(sql);
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

function reset() {
  return spawnSync("sh", ["scripts/reset-disposable-bookings.sh", container], {
    encoding: "utf8",
  });
}

test("disposable reset preserves unrelated data and rolls back on unsafe dependencies", () => {
  assert.match(container ?? "", /^supabase_db_rasoigo_reset_[a-zA-Z0-9_-]+$/);
  assert.notEqual(
    query("select current_setting('rasoigo.disposable_test', true)"),
    "phase3-architecture-reset",
  );
  const unmarked = reset();
  assert.notEqual(unmarked.status, 0);
  assert.match(unmarked.stderr, /not marked/);
  query(
    "alter database postgres set rasoigo.disposable_test = 'phase3-architecture-reset'",
  );

  const fixture = readFileSync(
    "supabase/tests/booking_occurrence_identity.test.sql",
    "utf8",
  ).split("select is((select count(distinct id)")[0];
  query(`${fixture}\ncommit;`);
  query(`
    insert into public.booking_visits (occurrence_id,service_date)
    values ('a6000000-0000-4000-8000-000000000009','2030-01-01');
    insert into public.booking_parent_change_events
      (booking_id,actor_id,previous_status,new_status,reason,affected_occurrences)
    values ('${booking}','${customer}','confirmed','cancelled','Reset fixture',0);
    insert into public.cook_documents (cook_id,kind,object_path,status)
    values ('${cook}','identity','${cook}/reset-test','approved');
    insert into public.booking_quotes
      (booking_id,customer_id,request_id,request_details,currency,frequency,selected_items,
       service_duration_minutes,pricing_key,pricing_updated_at,base_price,per_visit_price,visit_count,total)
    values ('${booking}','${customer}','a6000000-0000-4000-8000-000000000020','{}','INR',
      'monthly_once','[]',60,'test',now(),119,119,26,3094);
    insert into public.cook_support_requests (id,cook_id,booking_id,category,message)
    values ('a6000000-0000-4000-8000-000000000021','${admin}','${booking}','other','Test support request');
  `);
  const blocked = reset();
  assert.notEqual(blocked.status, 0);
  assert.match(blocked.stderr, /support or financial records/);
  assert.equal(query("select count(*) from public.customer_bookings"), "2");
  assert.equal(
    query("select count(*) from public.booking_occurrence_assignment_events"),
    "2",
  );

  query(
    "delete from public.cook_support_requests where id = 'a6000000-0000-4000-8000-000000000021'",
  );
  query(
    "create table public.reset_test_dependency (booking_id uuid references public.customer_bookings(id) on delete cascade)",
  );
  const unknown = reset();
  assert.notEqual(unknown.status, 0);
  assert.match(unknown.stderr, /Unreviewed booking foreign key/);
  assert.equal(query("select count(*) from public.customer_bookings"), "2");
  query("drop table public.reset_test_dependency");
  const configBefore = query("select count(*) from public.platform_settings");
  const cleared = reset();
  assert.equal(cleared.status, 0, cleared.stderr);
  assert.equal(query("select count(*) from public.customer_bookings"), "0");
  assert.equal(query("select count(*) from public.booking_occurrences"), "0");
  assert.equal(query("select count(*) from public.booking_visits"), "0");
  assert.equal(query("select count(*) from public.booking_quotes"), "0");
  assert.equal(
    query("select count(*) from public.booking_occurrence_assignment_events"),
    "0",
  );
  assert.equal(
    query("select count(*) from public.booking_parent_change_events"),
    "0",
  );
  assert.equal(
    query(
      `select count(*) from auth.users where id in ('${customer}','${admin}')`,
    ),
    "2",
  );
  assert.equal(
    query(
      "select count(*) from public.cook_profiles where id in ('a6000000-0000-4000-8000-000000000005','a6000000-0000-4000-8000-000000000006')",
    ),
    "2",
  );
  assert.equal(
    query(
      `select count(*) from public.cook_documents where cook_id = '${cook}'`,
    ),
    "1",
  );
  assert.equal(
    query(
      "select count(*) from public.service_areas where id = 'a6000000-0000-4000-8000-000000000003'",
    ),
    "1",
  );
  assert.equal(
    query("select count(*) from public.platform_settings"),
    configBefore,
  );
  assert.equal(
    query(`select count(*) from pg_trigger where tgname in
    ('occurrence_assignment_events_immutable','booking_quotes_immutable',
     'booking_parent_change_events_immutable') and tgenabled = 'O'`),
    "3",
  );
});
