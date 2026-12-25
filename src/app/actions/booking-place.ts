"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireCustomerSession } from "@/lib/supabase/customer-session";

const placeSchema = z.object({
  bookingId: z.uuid(),
  placeId: z.string().trim().min(1).max(255),
  address: z.string().min(1).max(2000),
});

export async function confirmBookingPlace(
  bookingId: string,
  placeId: string,
  address: string,
) {
  const { supabase } = await requireCustomerSession();
  const parsed = placeSchema.safeParse({ bookingId, placeId, address });
  if (!parsed.success) {
    return { error: "Select a place and try again." };
  }
  const { error } = await supabase.rpc("confirm_customer_booking_place", {
    p_booking_id: parsed.data.bookingId,
    p_place_id: parsed.data.placeId,
    p_expected_address: parsed.data.address,
  });
  if (error) {
    return { error: "Could not save this location. Refresh and try again." };
  }
  revalidatePath("/customer/bookings");
  revalidatePath("/cook/schedule");
  revalidatePath("/cook/dashboard");
  return { error: null };
}
