import type { Metadata } from "next";
import { FoodCatalogueBrowser } from "@/components/catalogue/food-catalogue-browser";
import { PortalShell } from "@/components/portals/portal-shell";
import { listFoodCatalogue } from "@/lib/database/catalogue";
import { requireCustomerSession } from "@/lib/supabase/customer-session";

export const metadata: Metadata = {
  title: "Menu | RasoiGo",
  description:
    "Choose dishes and optional extras for your RasoiGo home-cooking booking.",
};

export default async function CustomerMenuPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const { supabase } = await requireCustomerSession();
  const meals = await listFoodCatalogue(supabase);
  const menuSelectionRequired = params["select-menu"] === "required";

  return (
    <PortalShell kind="customer" section="menu">
      {menuSelectionRequired && (
        <p role="status" className="rg-card mb-6 p-4 text-sm">
          <span className="font-semibold">Choose your menu first.</span> Select
          at least one dish or extra before continuing to booking details.
        </p>
      )}
      <FoodCatalogueBrowser meals={meals} bookingActions />
    </PortalShell>
  );
}
