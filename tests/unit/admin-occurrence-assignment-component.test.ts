import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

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

const occurrence = {
  id: "a4000000-0000-4000-8000-000000000009",
  booking_id: "a4000000-0000-4000-8000-000000000008",
  service_date: "2030-01-08",
  start_time: "09:00:00",
  end_time: "10:30:00",
  duration_minutes: 90,
  status: "planned" as const,
  assigned_cook_id: null,
};

describe("admin occurrence assignment", () => {
  it("shows individual visit details and checks eligibility by occurrence", () => {
    const html = renderToStaticMarkup(
      createElement(AdminOccurrenceAssignment, {
        occurrence,
        assignedCook: null,
        bookingConfirmed: true,
        execution: null,
        now: Date.parse("2030-01-08T02:00:00Z"),
      }),
    );
    expect(html).toContain("8 Jan 2030");
    expect(html).toContain("09:00–10:30");
    expect(html).toContain("90 minutes");
    expect(html).toContain("Status: planned");
    expect(html).toContain("Check eligible cooks");
    expect(html).toContain(`name="occurrenceId" value="${occurrence.id}"`);
    expect(html).toContain("Flag for review");
  });

  it("offers occurrence-specific reassignment for an assigned future visit", () => {
    const html = renderToStaticMarkup(
      createElement(AdminOccurrenceAssignment, {
        occurrence: {
          ...occurrence,
          status: "scheduled",
          assigned_cook_id: "a4000000-0000-4000-8000-000000000003",
        },
        assignedCook: "Cook A",
        bookingConfirmed: true,
        execution: null,
        now: Date.parse("2030-01-08T02:00:00Z"),
      }),
    );
    expect(html).toContain("Status: scheduled");
    expect(html).toContain("Cook A");
    expect(html).toContain("Check eligible cooks");
  });

  it("does not offer assignment for a cancelled booking", () => {
    const html = renderToStaticMarkup(
      createElement(AdminOccurrenceAssignment, {
        occurrence,
        assignedCook: null,
        bookingConfirmed: false,
        execution: null,
        now: Date.parse("2030-01-08T02:00:00Z"),
      }),
    );
    expect(html).not.toContain("Check eligible cooks");
  });

  it("keeps same-booking occurrences in separate forms", () => {
    const second = {
      ...occurrence,
      id: "a4000000-0000-4000-8000-000000000010",
      start_time: "11:00:00",
      end_time: "12:30:00",
    };
    const html = renderToStaticMarkup(
      createElement(
        "div",
        null,
        createElement(AdminOccurrenceAssignment, {
          occurrence,
          assignedCook: null,
          bookingConfirmed: true,
          execution: null,
          now: Date.parse("2030-01-08T02:00:00Z"),
        }),
        createElement(AdminOccurrenceAssignment, {
          occurrence: second,
          assignedCook: null,
          bookingConfirmed: true,
          execution: null,
          now: Date.parse("2030-01-08T02:00:00Z"),
        }),
      ),
    );
    expect(html).toContain(`name="occurrenceId" value="${occurrence.id}"`);
    expect(html).toContain(`name="occurrenceId" value="${second.id}"`);
    expect(html).toContain("11:00–12:30");
  });

  it("shows unassigned execution and inconsistent timestamps without claiming verification", () => {
    const html = renderToStaticMarkup(
      createElement(AdminOccurrenceAssignment, {
        occurrence,
        assignedCook: null,
        bookingConfirmed: true,
        execution: {
          occurrence_id: occurrence.id,
          execution_status: "completed",
          arrived_at: null,
          verified_at: null,
          started_at: "2030-01-08T04:00:00Z",
          completed_at: "2030-01-08T03:00:00Z",
        },
        now: Date.parse("2030-01-08T06:00:00Z"),
      }),
    );
    expect(html).toContain("Unassigned execution");
    expect(html).toContain("timestamps or visit status are inconsistent");
    expect(html).toContain("Customer verification not recorded");
    expect(html).toContain("Service start:");
    expect(html).toContain("Service finish:");
  });

  it("flags missing arrival and unfinished service after the scheduled window", () => {
    const scheduled = {
      ...occurrence,
      status: "scheduled" as const,
      assigned_cook_id: "cook",
    };
    const html = renderToStaticMarkup(
      createElement(AdminOccurrenceAssignment, {
        occurrence: scheduled,
        assignedCook: "Cook A",
        bookingConfirmed: true,
        execution: {
          occurrence_id: occurrence.id,
          execution_status: "in_progress",
          arrived_at: null,
          verified_at: null,
          started_at: "2030-01-08T04:00:00Z",
          completed_at: null,
        },
        now: Date.parse("2030-01-08T06:00:00Z"),
      }),
    );
    expect(html).toContain("Arrival has not been recorded");
    expect(html).toContain("completion has not been recorded");
  });

  it("identifies a verified execution without an assigned cook", () => {
    const html = renderToStaticMarkup(
      createElement(AdminOccurrenceAssignment, {
        occurrence,
        assignedCook: null,
        bookingConfirmed: true,
        execution: {
          occurrence_id: occurrence.id,
          execution_status: "verified",
          arrived_at: "2030-01-08T03:30:00Z",
          verified_at: "2030-01-08T03:35:00Z",
          started_at: null,
          completed_at: null,
        },
        now: Date.parse("2030-01-08T03:36:00Z"),
      }),
    );
    expect(html).toContain("Unassigned verified execution");
    expect(html).toContain("Customer verification recorded");
  });
});
