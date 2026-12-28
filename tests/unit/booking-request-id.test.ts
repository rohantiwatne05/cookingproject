import { describe, expect, it, vi } from "vitest";
import {
  getBookingRequestStorageKey,
  getOrCreateBookingRequestId,
} from "@/lib/booking-request-id";

describe("booking retry IDs", () => {
  it("reuses the ID for matching booking details across retries", () => {
    const data = new Map<string, string>();
    const storage = {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
    };
    const createId = vi.fn().mockReturnValueOnce("first").mockReturnValueOnce("second");
    const details = { address: "address", dishIds: ["dish"], time: "09:00" };
    const key = getBookingRequestStorageKey(details);
    expect(getOrCreateBookingRequestId(storage, key, createId)).toBe("first");
    expect(getOrCreateBookingRequestId(storage, getBookingRequestStorageKey({ ...details }), createId)).toBe("first");
    const changedKey = getBookingRequestStorageKey({ ...details, time: "10:00" });
    expect(getOrCreateBookingRequestId(storage, changedKey, createId)).toBe("second");
    expect(createId).toHaveBeenCalledTimes(2);
  });

  it("surfaces storage failures instead of producing an unsafe retry ID", () => {
    const storage = {
      getItem: () => null,
      setItem: () => { throw new Error("Storage unavailable"); },
    };
    expect(() => getOrCreateBookingRequestId(storage, "key", () => "id"))
      .toThrow("Storage unavailable");
  });
});
