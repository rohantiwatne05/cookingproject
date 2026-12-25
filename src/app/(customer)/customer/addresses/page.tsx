import { CustomerAddressBook } from "@/components/portals/customer-address-book";
import { PortalShell } from "@/components/portals/portal-shell";
import { listCustomerAddresses } from "@/lib/database/customer-addresses";
import { requireCustomerSession } from "@/lib/supabase/customer-session";

export default async function CustomerAddressesPage() {
  const { supabase, userId } = await requireCustomerSession();
  const { data: addresses, error } = await listCustomerAddresses(
    supabase,
    userId,
  );

  if (error) {
    throw new Error("Unable to load your saved addresses.", { cause: error });
  }

  return (
    <PortalShell kind="customer" section="addresses">
      <CustomerAddressBook
        addresses={addresses ?? []}
        browserKey={process.env.GOOGLE_MAPS_BROWSER_KEY ?? ""}
      />
    </PortalShell>
  );
}
