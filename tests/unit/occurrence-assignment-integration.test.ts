import { spawnSync } from "node:child_process";
import { describe, expect, it, vi } from "vitest";

const container = process.env.RASOIGO_DISPOSABLE_DB_CONTAINER;
const adminId = "a5000000-0000-4000-8000-000000000002";
const bookingId = "a5000000-0000-4000-8000-000000000011";
const occurrenceId = "a5000000-0000-4000-8000-000000000016";
const cookId = "a5000000-0000-4000-8000-000000000004";
const requireAdminSession = vi.hoisted(() => vi.fn());
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin-session", () => ({ requireAdminSession }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
import { reassignOccurrence } from "@/app/actions/admin-occurrence";

function query(sql: string) {
  const result = spawnSync(
    "docker",
    [
      "exec",
      "-i",
      container!,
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
  if (result.status !== 0) throw new Error(result.stderr);
  return result.stdout.trim();
}

describe.skipIf(!container)(
  "admin action and disposable assignment database",
  () => {
    it("persists an assignment through the real action and database operation", async () => {
      expect(container).toMatch(
        /^supabase_db_rasoigo_occurrence_[a-zA-Z0-9_-]+$/,
      );
      expect(
        query("select current_setting('rasoigo.disposable_test', true)"),
      ).toBe("phase2-occurrence");
      const date = query(
        "select (now() at time zone 'Asia/Kolkata')::date + 11",
      );
      query(`insert into public.booking_occurrences (id,booking_id,service_date,start_time,end_time)
      values ('${occurrenceId}','${bookingId}','${date}','09:00','10:00')`);
      const rpc = vi.fn(async (_name: string, args: Record<string, string>) => {
        try {
          const literal = (value: string) => `'${value.replaceAll("'", "''")}'`;
          query(`set role service_role; select public.assign_booking_occurrence(
          ${literal(args.p_booking_id)},${literal(args.p_occurrence_id)},${literal(args.p_service_date)},
          ${literal(args.p_cook_id)},${literal(args.p_admin_id)},${literal(args.p_reason)})`);
          return { error: null };
        } catch (error) {
          return { error: { message: String(error) } };
        }
      });
      requireAdminSession.mockResolvedValue({
        admin: { rpc },
        userId: adminId,
      });
      const form = new FormData();
      form.set("bookingId", bookingId);
      form.set("occurrenceId", occurrenceId);
      form.set("serviceDate", date);
      form.set("cookId", cookId);
      form.set("reason", "Action integration test");
      expect(await reassignOccurrence({}, form)).toEqual({
        status: "success",
        message: "Visit assigned.",
      });
      expect(
        query(`select count(*) from public.booking_occurrences o
      join public.booking_occurrence_assignment_events e on e.occurrence_id = o.id
      where o.id = '${occurrenceId}' and o.status = 'scheduled'
        and o.assigned_cook_id = '${cookId}' and e.actor_id = '${adminId}'`),
      ).toBe("1");
    });
  },
);
