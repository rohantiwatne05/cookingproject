import Link from "next/link";
import { redirect } from "next/navigation";
import { z } from "zod";
import { CustomerBookingForm } from "@/components/portals/customer-booking-form";
import { PortalShell } from "@/components/portals/portal-shell";
import { listCustomerAddresses } from "@/lib/database/customer-addresses";
import { listFoodCatalogue } from "@/lib/database/catalogue";
import { getServiceBasePrices } from "@/lib/service-pricing-settings";
import { requireCustomerSession } from "@/lib/supabase/customer-session";
import { getServiceDurationOptions } from "@/lib/service-durations";
import {
  customerBookingMenuSelectionSchema,
  type BookingMenuItemSnapshot,
} from "@/lib/validation/customer-booking";

const bookingPageParamsSchema = z.object({
  scheduleType: z.enum(["one_time", "recurring"]).optional(),
  dish: z.union([z.uuid(), z.array(z.uuid())]).optional(),
  extra: z.union([z.uuid(), z.array(z.uuid())]).optional(),
});

function toList(value: string | string[] | undefined) {
  return value === undefined ? [] : Array.isArray(value) ? value : [value];
}

export default async function NewCustomerBookingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const parsedParams = bookingPageParamsSchema.safeParse(await searchParams);
  if (!parsedParams.success) {
    throw new Error("The booking link contains invalid menu selections.", {
      cause: parsedParams.error,
    });
  }

  const selectionResult = customerBookingMenuSelectionSchema.safeParse({
    dishIds: toList(parsedParams.data.dish),
    extraIds: toList(parsedParams.data.extra),
  });
  if (!selectionResult.success) {
    redirect("/customer/menu?select-menu=required");
  }

  const menuSelection = selectionResult.data;
  const { supabase, userId } = await requireCustomerSession();
  const [addressesResult, meals, basePrices, durationOptions] =
    await Promise.all([
      listCustomerAddresses(supabase, userId),
      listFoodCatalogue(supabase),
      getServiceBasePrices(),
      getServiceDurationOptions(supabase),
    ]);

  if (addressesResult.error) {
    throw new Error("Unable to load your saved addresses.", {
      cause: addressesResult.error,
    });
  }

  const selectedDishes = meals.flatMap((meal) =>
    meal.subcategories.flatMap((subcategory) =>
      subcategory.dishes.map(
        (dish) =>
          ({
            kind: "dish",
            id: dish.id,
            name: dish.name,
            dietaryType: dish.dietary_type,
          }) satisfies BookingMenuItemSnapshot,
      ),
    ),
  );
  const selectedExtras = meals.flatMap((meal) =>
    meal.extras.map(
      (extra) =>
        ({
          kind: "extra",
          id: extra.id,
          name: extra.name,
        }) satisfies BookingMenuItemSnapshot,
    ),
  );
  const dishesById = new Map(selectedDishes.map((dish) => [dish.id, dish]));
  const extrasById = new Map(selectedExtras.map((extra) => [extra.id, extra]));
  const selectedMenuItems = [
    ...menuSelection.dishIds.map((id) => dishesById.get(id)),
    ...menuSelection.extraIds.map((id) => extrasById.get(id)),
  ];

  if (selectedMenuItems.some((item) => item === undefined)) {
    return (
      <PortalShell kind="customer" section="bookings">
        <div
          role="alert"
          className="border-border bg-background mt-8 rounded-2xl border p-6"
        >
          <p className="font-semibold">
            Some menu items are no longer available.
          </p>
          <p className="text-muted-foreground mt-2 leading-relaxed">
            Return to the menu and choose from the current catalogue.
          </p>
          <Link
            href="/customer/menu"
            className="text-primary mt-4 inline-flex font-bold underline underline-offset-4"
          >
            Back to menu
          </Link>
        </div>
      </PortalShell>
    );
  }

  return (
    <PortalShell kind="customer" section="bookings">
      <div className="mt-8">
        <p className="text-muted-foreground leading-relaxed">
          Choose a start time first. Then set your group size and select an
          available cook or let RasoiGo assign one automatically.
        </p>
        <CustomerBookingForm
          addresses={addressesResult.data ?? []}
          basePrices={basePrices}
          enabledDurations={durationOptions
            .filter((option) => option.enabled)
            .map((option) => option.minutes)}
          initialScheduleType={parsedParams.data.scheduleType ?? "one_time"}
          meals={meals}
          selectedDishIds={menuSelection.dishIds}
          selectedExtraIds={menuSelection.extraIds}
          selectedMenuItems={selectedMenuItems.filter(
            (item): item is BookingMenuItemSnapshot => item !== undefined,
          )}
        />
      </div>
    </PortalShell>
  );
}
