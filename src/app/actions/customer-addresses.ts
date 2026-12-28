"use server";

import { revalidatePath } from "next/cache";
import {
  deleteCustomerAddress as deleteCustomerAddressRecord,
  insertCustomerAddress,
  setDefaultCustomerAddress as setDefaultCustomerAddressRecord,
  updateCustomerAddress as updateCustomerAddressRecord,
} from "@/lib/database/customer-addresses";
import { requireCustomerSession } from "@/lib/supabase/customer-session";
import {
  customerAddressIdSchema,
  customerAddressSchema,
  type CustomerAddressField,
} from "@/lib/validation/customer-address";

export type CustomerAddressActionState = {
  status?: "success" | "error";
  message?: string;
  fieldErrors?: Partial<Record<CustomerAddressField, string[] | undefined>>;
};

function parseAddress(formData: FormData) {
  return customerAddressSchema.safeParse({
    label: formData.get("label"),
    addressLine1: formData.get("addressLine1"),
    addressLine2: formData.get("addressLine2"),
    landmark: formData.get("landmark"),
    city: formData.get("city"),
    state: formData.get("state"),
    postalCode: formData.get("postalCode"),
    serviceAreaId: formData.get("serviceAreaId"),
  });
}

function parseAddressId(addressId: string) {
  return customerAddressIdSchema.safeParse(addressId);
}

export async function addCustomerAddress(
  _previousState: CustomerAddressActionState,
  formData: FormData,
): Promise<CustomerAddressActionState> {
  const { supabase } = await requireCustomerSession();
  const parsed = parseAddress(formData);

  if (!parsed.success) {
    return {
      status: "error",
      message: "Check the address details and try again.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const { error } = await insertCustomerAddress(supabase, parsed.data);
  if (error) {
    if (error.message.includes("active locality matching")) {
      return {
        status: "error",
        message: "Choose an active locality matching your city, state and PIN.",
        fieldErrors: { serviceAreaId: ["Choose a matching locality."] },
      };
    }
    return {
      status: "error",
      message:
        "We couldn't save this address. Check Supabase is running and try again.",
    };
  }

  revalidatePath("/customer/addresses");
  return { status: "success", message: "Address saved." };
}

export async function editCustomerAddress(
  addressId: string,
  _previousState: CustomerAddressActionState,
  formData: FormData,
): Promise<CustomerAddressActionState> {
  const { supabase, userId } = await requireCustomerSession();
  const parsedId = parseAddressId(addressId);
  if (!parsedId.success) {
    return { status: "error", message: "This address could not be found." };
  }

  const parsed = parseAddress(formData);
  if (!parsed.success) {
    return {
      status: "error",
      message: "Check the address details and try again.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const { data, error } = await updateCustomerAddressRecord(
    supabase,
    userId,
    parsedId.data,
    parsed.data,
    formData.has("serviceAreaId"),
  );
  if (error) {
    if (error.message.includes("active locality matching")) {
      return {
        status: "error",
        message: "Choose an active locality matching your city, state and PIN.",
        fieldErrors: { serviceAreaId: ["Choose a matching locality."] },
      };
    }
    return {
      status: "error",
      message:
        "We couldn't update this address. Check Supabase is running and try again.",
    };
  }
  if (!data) {
    return {
      status: "error",
      message: "This address could not be found or is no longer available.",
    };
  }

  revalidatePath("/customer/addresses");
  return { status: "success", message: "Address updated." };
}

export async function makeCustomerAddressDefault(
  addressId: string,
  _previousState: CustomerAddressActionState,
  _formData: FormData,
): Promise<CustomerAddressActionState> {
  void _previousState;
  void _formData;
  const { supabase } = await requireCustomerSession();
  const parsedId = parseAddressId(addressId);
  if (!parsedId.success) {
    return { status: "error", message: "This address could not be found." };
  }

  const { error } = await setDefaultCustomerAddressRecord(
    supabase,
    parsedId.data,
  );
  if (error) {
    return {
      status: "error",
      message:
        "We couldn't change the default address. Check Supabase is running and try again.",
    };
  }

  revalidatePath("/customer/addresses");
  return { status: "success", message: "Default address updated." };
}

export async function removeCustomerAddress(
  addressId: string,
  _previousState: CustomerAddressActionState,
  _formData: FormData,
): Promise<CustomerAddressActionState> {
  void _previousState;
  void _formData;
  const { supabase, userId } = await requireCustomerSession();
  const parsedId = parseAddressId(addressId);
  if (!parsedId.success) {
    return { status: "error", message: "This address could not be found." };
  }

  const { data, error } = await deleteCustomerAddressRecord(
    supabase,
    userId,
    parsedId.data,
  );
  if (error) {
    return {
      status: "error",
      message:
        "We couldn't delete this address. Check Supabase is running and try again.",
    };
  }
  if (!data) {
    return {
      status: "error",
      message: "This address could not be found or is no longer available.",
    };
  }

  revalidatePath("/customer/addresses");
  return { status: "success", message: "Address deleted." };
}
