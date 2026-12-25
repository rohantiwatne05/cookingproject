import { describe, expect, it } from "vitest";
import { cookApplicationSchema } from "@/lib/validation/cook-application";
import { cookAvailabilityUpdateSchema } from "@/lib/validation/cook-portal";

const validApplication = {
  fullName: "Asha Cook",
  phone: "+91 98765-43210",
  supportedCuisines: ["North Indian", "Gujarati"],
  canCookNonVeg: "on",
  servicePostalCodes: "411001, 411002",
  availableWeekdays: ["1", "3", "5"],
  availableFrom: "09:00",
  availableTo: "17:00",
  experienceYears: "",
  bio: "",
};

describe("cookApplicationSchema", () => {
  it("normalizes the mobile number and splits service PIN codes", () => {
    const result = cookApplicationSchema.safeParse(validApplication);

    expect(result.success).toBe(true);
    if (!result.success) return;

    expect(result.data.phone).toBe("+919876543210");
    expect(result.data.servicePostalCodes).toEqual(["411001", "411002"]);
    expect(result.data.availableWeekdays).toEqual([1, 3, 5]);
    expect(result.data.canCookNonVeg).toBe(true);
    expect(result.data.experienceYears).toBeUndefined();
    expect(result.data.bio).toBeNull();
  });

  describe("cookAvailabilityUpdateSchema", () => {
    const availability = {
      servicePostalCodes: "411001",
      availableWeekdays: ["1", "3"],
      availableFrom: "08:00",
      availableTo: "12:00",
      eveningFrom: "16:00",
      eveningTo: "20:00",
    };

    it("accepts two windows totaling up to eight hours", () => {
      expect(cookAvailabilityUpdateSchema.safeParse(availability).success).toBe(
        true,
      );
      expect(
        cookAvailabilityUpdateSchema.safeParse({
          ...availability,
          availableFrom: "06:00",
          availableTo: "09:00",
          eveningTo: "21:00",
        }).success,
      ).toBe(true);
      expect(
        cookAvailabilityUpdateSchema.safeParse({
          ...availability,
          eveningTo: "19:30",
        }).success,
      ).toBe(true);
    });

    it("rejects missing, reversed, out-of-range, or overlong windows", () => {
      for (const changes of [
        { eveningFrom: "" },
        { availableFrom: "05:59" },
        { availableTo: "16:01" },
        { eveningFrom: "15:59" },
        { eveningTo: "21:01" },
        { eveningFrom: "18:00", eveningTo: "18:00" },
        { eveningTo: "20:01" },
      ]) {
        expect(
          cookAvailabilityUpdateSchema.safeParse({
            ...availability,
            ...changes,
          }).success,
        ).toBe(false);
      }
    });
  });

  it("rejects invalid PIN codes, duplicate days, missing cuisines, and reversed availability", () => {
    expect(
      cookApplicationSchema.safeParse({
        ...validApplication,
        servicePostalCodes: "411001, 41100",
      }).success,
    ).toBe(false);
    expect(
      cookApplicationSchema.safeParse({
        ...validApplication,
        availableWeekdays: ["1", "1"],
      }).success,
    ).toBe(false);
    expect(
      cookApplicationSchema.safeParse({
        ...validApplication,
        supportedCuisines: [],
      }).success,
    ).toBe(false);
    expect(
      cookApplicationSchema.safeParse({
        ...validApplication,
        availableFrom: "17:00",
        availableTo: "09:00",
      }).success,
    ).toBe(false);
  });
});
