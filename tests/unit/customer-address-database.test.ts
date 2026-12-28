import { createClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { updateCustomerAddress } from "@/lib/database/customer-addresses";
import type { Database } from "@/types/database";

describe("customer address updates", () => {
  it.each([
    [false, false],
    [true, true],
  ])(
    "only sends a locality change when explicitly requested (%s)",
    async (updateLocality, localityIncluded) => {
      const fetch = vi.fn(
        async (input: RequestInfo | URL, init?: RequestInit) => {
          void input;
          void init;
          return Response.json({ id: "address" });
        },
      );
      const client = createClient<Database>("http://localhost:54321", "test", {
        global: { fetch },
      });

      await updateCustomerAddress(
        client,
        "customer",
        "address",
        {
          label: "Home",
          addressLine1: "Flat 5",
          addressLine2: null,
          landmark: null,
          city: "Pune",
          state: "Maharashtra",
          postalCode: "411001",
          serviceAreaId: null,
        },
        updateLocality,
      );

      const body = JSON.parse(String(fetch.mock.calls[0]?.[1]?.body));
      expect(Object.hasOwn(body, "service_area_id")).toBe(localityIncluded);
      if (localityIncluded) expect(body.service_area_id).toBeNull();
    },
  );
});
