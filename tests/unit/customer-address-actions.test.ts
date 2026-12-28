import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  updateCustomerAddress: vi.fn(),
  requireCustomerSession: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/database/customer-addresses", () => ({
  updateCustomerAddress: mocks.updateCustomerAddress,
}));
vi.mock("@/lib/supabase/customer-session", () => ({
  requireCustomerSession: mocks.requireCustomerSession,
}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));

import { editCustomerAddress } from "@/app/actions/customer-addresses";

const addressId = "e8000000-0000-4000-8000-000000000003";

function addressForm() {
  const form = new FormData();
  for (const [key, value] of Object.entries({
    label: "Home",
    addressLine1: "Flat 5, Building A",
    addressLine2: "",
    landmark: "",
    city: "Pune",
    state: "Maharashtra",
    postalCode: "411001",
  })) {
    form.set(key, value);
  }
  return form;
}

describe("editing a customer address", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireCustomerSession.mockResolvedValue({
      supabase: {},
      userId: "customer",
    });
    mocks.updateCustomerAddress.mockResolvedValue({
      data: { id: addressId },
      error: null,
    });
  });

  it("preserves locality when an older form does not submit the field", async () => {
    expect(
      await editCustomerAddress(addressId, {}, addressForm()),
    ).toMatchObject({
      status: "success",
    });
    expect(mocks.updateCustomerAddress).toHaveBeenCalledWith(
      {},
      "customer",
      addressId,
      expect.objectContaining({ serviceAreaId: null }),
      false,
    );
  });

  it("allows an explicitly submitted empty locality to clear it", async () => {
    const form = addressForm();
    form.set("serviceAreaId", "");
    expect(await editCustomerAddress(addressId, {}, form)).toMatchObject({
      status: "success",
    });
    expect(mocks.updateCustomerAddress).toHaveBeenCalledWith(
      {},
      "customer",
      addressId,
      expect.objectContaining({ serviceAreaId: null }),
      true,
    );
  });
});
