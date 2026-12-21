import { describe, expect, it } from "vitest";
import { formatTimeInIndia } from "@/lib/format-time";

describe("formatTimeInIndia", () => {
  it.each([
    ["00:05:00", "12:05 am IST"],
    ["12:05:00", "12:05 pm IST"],
    ["14:05:00", "2:05 pm IST"],
    ["23:59:00", "11:59 pm IST"],
  ])("formats %s deterministically", (time, formatted) => {
    expect(formatTimeInIndia(time)).toBe(formatted);
  });

  it("rejects malformed or out-of-range values", () => {
    expect(() => formatTimeInIndia("24:00:00")).toThrow(RangeError);
    expect(() => formatTimeInIndia("9:05")).toThrow(RangeError);
  });
});
