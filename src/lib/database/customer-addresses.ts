import type { SupabaseClient } from "@supabase/supabase-js";
import type { CustomerAddressInput } from "@/lib/validation/customer-address";
import type { Database } from "@/types/database";

type CustomerAddressClient = SupabaseClient<Database>;

export type CustomerAddress =
  Database["public"]["Tables"]["customer_addresses"]["Row"];

const customerAddressColumns =
  "id, user_id, label, address_line_1, address_line_2, landmark, city, state, postal_code, service_area_id, is_default, created_at";

export function listCustomerAddresses(
  supabase: CustomerAddressClient,
  userId: string,
) {
  return supabase
    .from("customer_addresses")
    .select(customerAddressColumns)
    .eq("user_id", userId)
    .order("is_default", { ascending: false })
    .order("created_at", { ascending: false });
}

export function getCustomerAddressPostalCode(
  supabase: CustomerAddressClient,
  userId: string,
  addressId: string,
) {
  return supabase
    .from("customer_addresses")
    .select("postal_code")
    .eq("user_id", userId)
    .eq("id", addressId)
    .maybeSingle();
}

export function insertCustomerAddress(
  supabase: CustomerAddressClient,
  address: CustomerAddressInput,
) {
  return supabase
    .from("customer_addresses")
    .insert({
      label: address.label,
      address_line_1: address.addressLine1,
      address_line_2: address.addressLine2,
      landmark: address.landmark,
      city: address.city,
      state: address.state,
      postal_code: address.postalCode,
      service_area_id: address.serviceAreaId,
    })
    .select(customerAddressColumns)
    .single();
}

export function updateCustomerAddress(
  supabase: CustomerAddressClient,
  userId: string,
  addressId: string,
  address: CustomerAddressInput,
  updateLocality: boolean,
) {
  return supabase
    .from("customer_addresses")
    .update({
      label: address.label,
      address_line_1: address.addressLine1,
      address_line_2: address.addressLine2,
      landmark: address.landmark,
      city: address.city,
      state: address.state,
      postal_code: address.postalCode,
      ...(updateLocality ? { service_area_id: address.serviceAreaId } : {}),
    })
    .eq("user_id", userId)
    .eq("id", addressId)
    .select("id")
    .maybeSingle();
}

export function deleteCustomerAddress(
  supabase: CustomerAddressClient,
  userId: string,
  addressId: string,
) {
  return supabase
    .from("customer_addresses")
    .delete()
    .eq("user_id", userId)
    .eq("id", addressId)
    .select("id")
    .maybeSingle();
}

export function setDefaultCustomerAddress(
  supabase: CustomerAddressClient,
  addressId: string,
) {
  return supabase.rpc("set_default_customer_address", {
    address_id: addressId,
  });
}
