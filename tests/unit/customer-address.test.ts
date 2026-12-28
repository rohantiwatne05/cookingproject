import { describe, expect, it } from "vitest";
import { customerAddressSchema } from "@/lib/validation/customer-address";

const validAddress = {
  label: "Home",
  addressLine1: "Flat 5, Building A",
  addressLine2: "",
  landmark: "",
  city: "Pune",
  state: "Maharashtra",
  postalCode: "411001",
};

describe("customerAddressSchema", () => {
  it("trims fields and converts blank optional details to null", () => {
    expect(
      customerAddressSchema.parse({
        ...validAddress,
        label: "  Home  ",
        addressLine2: "  ",
      }),
    ).toMatchObject({
      label: "Home",
      addressLine2: null,
      landmark: null,
    });
  });

  it("rejects PIN codes that are not exactly six digits", () => {
    expect(
      customerAddressSchema.safeParse({
        ...validAddress,
        postalCode: "41100",
      }).success,
    ).toBe(false);
    expect(
      customerAddressSchema.safeParse({
        ...validAddress,
        postalCode: "41100A",
      }).success,
    ).toBe(false);
  });

  it("accepts an optional locality and rejects malformed locality IDs", () => {
    expect(
      customerAddressSchema.parse({ ...validAddress, serviceAreaId: "" })
        .serviceAreaId,
    ).toBeNull();
    expect(
      customerAddressSchema.parse({
        ...validAddress,
        serviceAreaId: "e8000000-0000-4000-8000-000000000003",
      }).serviceAreaId,
    ).toBe("e8000000-0000-4000-8000-000000000003");
    expect(
      customerAddressSchema.safeParse({
        ...validAddress,
        serviceAreaId: "not-an-id",
      }).success,
    ).toBe(false);
  });
});
