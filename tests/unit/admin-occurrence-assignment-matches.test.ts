import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const actionState = vi.hoisted(() => vi.fn());
vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  useActionState: actionState,
}));
vi.mock("@/app/actions/admin-occurrence", () => ({
  findOccurrenceCooks: vi.fn(),
  reassignOccurrence: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/app/actions/occurrence-execution", () => ({
  transitionAdminOccurrence: vi.fn(),
  transitionCookOccurrence: vi.fn(),
  transitionCustomerOccurrence: vi.fn(),
}));
import { AdminOccurrenceAssignment } from "@/components/portals/admin-occurrence-assignment";

describe("eligible occurrence cooks", () => {
  it("offers only returned cooks and carries the exact occurrence identity", () => {
    actionState
      .mockReturnValueOnce([
        {
          status: "success",
          cooks: [{ id: "cook-1", displayName: "Cook One" }],
        },
        vi.fn(),
        false,
      ])
      .mockReturnValueOnce([{}, vi.fn(), false]);
    const html = renderToStaticMarkup(
      createElement(AdminOccurrenceAssignment, {
        occurrence: {
          id: "visit-1",
          booking_id: "booking-1",
          service_date: "2030-01-08",
          start_time: "09:00",
          end_time: "10:00",
          duration_minutes: 60,
          status: "planned",
          assigned_cook_id: null,
        },
        assignedCook: null,
        bookingConfirmed: true,
        execution: null,
        now: Date.parse("2030-01-08T02:00:00Z"),
      }),
    );
    expect(html).toContain('name="occurrenceId" value="visit-1"');
    expect(html).toContain('<option value="cook-1">Cook One</option>');
    expect(html).toContain('name="reason"');
    expect(html).toContain("Availability is checked again when you assign.");
  });
});
