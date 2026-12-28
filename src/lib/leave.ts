import type { Database } from "@/types/database";

type Leave = Database["public"]["Tables"]["cook_leave_requests"]["Row"];

export function leaveWhen(
  leave: Pick<Leave, "leave_date" | "full_day" | "start_time" | "end_time">,
) {
  const date = new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(`${leave.leave_date}T00:00:00Z`));
  return leave.full_day
    ? `${date} · Full day`
    : `${date} · ${leave.start_time.slice(0, 5)}–${leave.end_time.slice(0, 5)} (India time)`;
}
