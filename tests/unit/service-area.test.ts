import { describe, expect, it } from "vitest";
import {
  serviceAreaRecordSchema,
  serviceAreaSchema,
} from "@/lib/validation/service-area";

describe("serviceAreaSchema", () => {
  it("accepts a valid Pune service area", () => {
    expect(
      serviceAreaSchema.safeParse({
        name: "Pune Central",
        city: "Pune",
        state: "Maharashtra",
        postal_codes: ["411001", "411004"],
        is_active: true,
      }).success,
    ).toBe(true);
  });

  describe("serviceAreaRecordSchema", () => {
    it.each(["2026-12-24T09:30:00+00:00", "2026-12-24T09:30:00Z"])(
      "accepts a database timestamp with a timezone: %s",
      (created_at) => {
        expect(
          serviceAreaRecordSchema.safeParse({
            id: "d4110360-0000-4000-9000-000000000001",
            name: "[STAGING TEST] Pune 411036",
            city: "Pune",
            state: "Maharashtra",
            postal_codes: ["411036"],
            is_active: true,
            created_at,
          }).success,
        ).toBe(true);
      },
    );
  });

  it("rejects malformed postal codes", () => {
    expect(
      serviceAreaSchema.safeParse({
        name: "Pune Central",
        city: "Pune",
        state: "Maharashtra",
        postal_codes: ["41100"],
        is_active: true,
      }).success,
    ).toBe(false);
  });
});
