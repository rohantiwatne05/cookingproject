import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.hoisted(() => vi.fn());
const requireAdminSession = vi.hoisted(() => vi.fn());
const listAvailableCooksForOccurrence = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/admin-session", () => ({ requireAdminSession }));
vi.mock("@/lib/database/occurrence-matcher", () => ({
  listAvailableCooksForOccurrence,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
import {
  findOccurrenceCooks,
  reassignOccurrence,
} from "@/app/actions/admin-occurrence";

const bookingId = "a4000000-0000-4000-8000-000000000008";
const cookId = "a4000000-0000-4000-8000-000000000004";

function form() {
  const data = new FormData();
  data.set("bookingId", bookingId);
  data.set("serviceDate", "2030-01-08");
  data.set("cookId", cookId);
  data.set("reason", "Coverage");
  return data;
}

describe("admin occurrence reassignment", () => {
  beforeEach(() => {
    rpc.mockReset().mockResolvedValue({ error: null });
    requireAdminSession.mockReset().mockResolvedValue({
      admin: { rpc },
      userId: "admin-id",
    });
    listAvailableCooksForOccurrence.mockReset().mockResolvedValue({
      data: [{ id: cookId, display_name: "Eligible cook" }],
      error: null,
    });
  });

  it("uses the authenticated admin identity for the reassignment", async () => {
    expect((await reassignOccurrence({}, form())).status).toBe("success");
    expect(rpc).toHaveBeenCalledWith("reassign_booking_occurrence", {
      p_booking_id: bookingId,
      p_service_date: "2030-01-08",
      p_cook_id: cookId,
      p_admin_id: "admin-id",
      p_reason: "Coverage",
    });
  });

  it("rejects unauthorized users and invalid requests", async () => {
    requireAdminSession.mockRejectedValueOnce(new Error("not authorized"));
    await expect(reassignOccurrence({}, form())).rejects.toThrow(
      "not authorized",
    );
    const invalid = form();
    invalid.set("reason", " ");
    expect((await reassignOccurrence({}, invalid)).status).toBe("error");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("reports an ineligible replacement", async () => {
    rpc.mockResolvedValueOnce({
      error: { message: "The replacement cook is not eligible or available" },
    });
    expect(await reassignOccurrence({}, form())).toEqual({
      status: "error",
      message: "The replacement cook is not eligible or available",
    });
  });

  it("assigns an occurrence using the authenticated administrator", async () => {
    const request = form();
    request.set("occurrenceId", "a4000000-0000-4000-8000-000000000009");
    request.set("adminId", "attacker-controlled-id");
    expect(await reassignOccurrence({}, request)).toEqual({
      status: "success",
      message: "Visit assigned.",
    });

    expect(rpc).toHaveBeenCalledWith("assign_booking_occurrence", {
      p_booking_id: bookingId,
      p_occurrence_id: "a4000000-0000-4000-8000-000000000009",
      p_service_date: "2030-01-08",
      p_cook_id: cookId,
      p_admin_id: "admin-id",
      p_reason: "Coverage",
    });
  });

  it("reassigns the exact occurrence only if the expected cook still matches", async () => {
    const request = form();
    request.set("occurrenceId", "a4000000-0000-4000-8000-000000000009");
    request.set("expectedCookId", "a4000000-0000-4000-8000-000000000003");
    expect(await reassignOccurrence({}, request)).toEqual({
      status: "success",
      message: "Visit reassigned.",
    });
    expect(rpc).toHaveBeenCalledWith("reassign_assigned_booking_occurrence", {
      p_booking_id: bookingId,
      p_occurrence_id: "a4000000-0000-4000-8000-000000000009",
      p_service_date: "2030-01-08",
      p_expected_cook_id: "a4000000-0000-4000-8000-000000000003",
      p_cook_id: cookId,
      p_admin_id: "admin-id",
      p_reason: "Coverage",
    });
  });

  it("checks matches for the exact booking and occurrence", async () => {
    const request = form();
    request.set("occurrenceId", "a4000000-0000-4000-8000-000000000009");
    expect(await findOccurrenceCooks({}, request)).toEqual({
      status: "success",
      cooks: [{ id: cookId, displayName: "Eligible cook" }],
      message: undefined,
    });
    expect(listAvailableCooksForOccurrence).toHaveBeenCalledWith(
      bookingId,
      "a4000000-0000-4000-8000-000000000009",
    );
  });

  it("does not return matches without an admin session", async () => {
    listAvailableCooksForOccurrence.mockRejectedValueOnce(
      new Error("not authorized"),
    );
    const request = form();
    request.set("occurrenceId", "a4000000-0000-4000-8000-000000000009");
    await expect(findOccurrenceCooks({}, request)).rejects.toThrow(
      "not authorized",
    );
  });

  it("does not fall back when the matcher rejects the occurrence", async () => {
    listAvailableCooksForOccurrence.mockResolvedValueOnce({
      data: null,
      error: { message: "Occurrence not found or booking unavailable" },
    });
    const logger = vi.spyOn(console, "error").mockImplementation(() => {});
    const request = form();
    request.set("occurrenceId", "a4000000-0000-4000-8000-000000000009");
    expect(await findOccurrenceCooks({}, request)).toMatchObject({
      status: "error",
    });
    expect(rpc).not.toHaveBeenCalled();
    logger.mockRestore();
  });

  it("rejects malformed occurrence requests instead of using the legacy action", async () => {
    const request = form();
    request.set("occurrenceId", "invalid");
    expect(await reassignOccurrence({}, request)).toMatchObject({
      status: "error",
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("does not submit occurrence assignments without an authorized session", async () => {
    const request = form();
    request.set("occurrenceId", "a4000000-0000-4000-8000-000000000009");
    requireAdminSession.mockRejectedValueOnce(new Error("not authorized"));
    await expect(reassignOccurrence({}, request)).rejects.toThrow(
      "not authorized",
    );
    expect(rpc).not.toHaveBeenCalled();
  });

  it("reports an unavailable occurrence cook", async () => {
    const request = form();
    request.set("occurrenceId", "a4000000-0000-4000-8000-000000000009");
    rpc.mockResolvedValueOnce({
      error: { message: "The selected cook is not eligible or available" },
    });
    expect(await reassignOccurrence({}, request)).toEqual({
      status: "error",
      message: "The selected cook is not eligible or available",
    });
  });
});
