import { CustomerAddressBook } from "@/components/portals/customer-address-book";
import { PortalShell } from "@/components/portals/portal-shell";
import { listCustomerAddresses } from "@/lib/database/customer-addresses";
import { listServiceAreas } from "@/lib/database/service-areas";
import { requireCustomerSession } from "@/lib/supabase/customer-session";

export default async function CustomerAddressesPage() {
  const { supabase, userId } = await requireCustomerSession();
  const [{ data: addresses, error }, localities] = await Promise.all([
    listCustomerAddresses(supabase, userId),
    listServiceAreas(),
  ]);

  if (error) {
    throw new Error("Unable to load your saved addresses.", { cause: error });
  }

  return (
    <PortalShell kind="customer" section="addresses">
      <CustomerAddressBook
        addresses={addresses ?? []}
        localities={localities}
        browserKey={process.env.GOOGLE_MAPS_BROWSER_KEY ?? ""}
      />
    </PortalShell>
  );
}
