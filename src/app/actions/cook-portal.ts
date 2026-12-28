"use server";

import { revalidatePath } from "next/cache";
import { requireCookSession } from "@/lib/supabase/cook-session";
import {
  cookAvailabilityUpdateSchema,
  cookLocalitiesSchema,
  cookProfileUpdateSchema,
  cookSkillsUpdateSchema,
} from "@/lib/validation/cook-portal";

type CookPortalState = {
  status?: "success" | "error";
  message?: string;
};

export async function updateCookProfile(
  _previousState: CookPortalState,
  formData: FormData,
): Promise<CookPortalState> {
  const parsed = cookProfileUpdateSchema.safeParse({
    fullName: formData.get("fullName"),
    experienceYears: formData.get("experienceYears"),
    bio: formData.get("bio") ?? "",
  });
  if (!parsed.success) {
    return {
      status: "error",
      message:
        parsed.error.issues[0]?.message ??
        "Check the profile details and retry.",
    };
  }

  const { supabase } = await requireCookSession();
  const { error } = await supabase.rpc("update_cook_profile", {
    p_full_name: parsed.data.fullName,
    p_experience_years: parsed.data.experienceYears ?? null,
    p_bio: parsed.data.bio,
  });
  if (error) {
    return {
      status: "error",
      message: "We couldn't save your profile. Refresh the page and try again.",
    };
  }

  revalidatePath("/cook/profile");
  revalidatePath("/cook/skills");
  return { status: "success", message: "Your cook profile has been updated." };
}

export async function updateCookSkills(
  _previousState: CookPortalState,
  formData: FormData,
): Promise<CookPortalState> {
  const parsed = cookSkillsUpdateSchema.safeParse({
    supportedCuisines: formData.getAll("supportedCuisines"),
    canCookNonVeg: formData.get("canCookNonVeg"),
  });
  if (!parsed.success) {
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "Check your cooking skills.",
    };
  }

  const { supabase } = await requireCookSession();
  const { error } = await supabase.rpc("update_cook_skills", {
    p_supported_cuisines: parsed.data.supportedCuisines,
    p_can_cook_non_veg: parsed.data.canCookNonVeg,
  });
  if (error) {
    return {
      status: "error",
      message: "We couldn't update your skills. Please try again.",
    };
  }

  revalidatePath("/cook/skills");
  return { status: "success", message: "Your cooking skills are updated." };
}

export async function updateCookAvailability(
  _previousState: CookPortalState,
  formData: FormData,
): Promise<CookPortalState> {
  const parsed = cookAvailabilityUpdateSchema.safeParse({
    servicePostalCodes: formData.get("servicePostalCodes"),
    availableWeekdays: formData.getAll("availableWeekdays"),
    availableFrom: formData.get("availableFrom"),
    availableTo: formData.get("availableTo"),
    eveningFrom: formData.get("eveningFrom"),
    eveningTo: formData.get("eveningTo"),
  });
  if (!parsed.success) {
    return {
      status: "error",
      message:
        parsed.error.issues[0]?.message ??
        "Check your service areas and availability.",
    };
  }

  const { supabase } = await requireCookSession();
  const { error } = await supabase.rpc("update_cook_availability", {
    p_service_postal_codes: parsed.data.servicePostalCodes,
    p_available_weekdays: parsed.data.availableWeekdays,
    p_available_from: parsed.data.availableFrom,
    p_available_to: parsed.data.availableTo,
    p_evening_from: parsed.data.eveningFrom,
    p_evening_to: parsed.data.eveningTo,
  });
  if (error) {
    return {
      status: "error",
      message: "We couldn't update your availability. Please try again.",
    };
  }

  revalidatePath("/cook/availability");
  revalidatePath("/cook/schedule");
  return {
    status: "success",
    message: "Your service areas and availability are updated.",
  };
}

export async function updateCookServiceAreas(
  _previousState: CookPortalState,
  formData: FormData,
): Promise<CookPortalState> {
  const parsed = cookLocalitiesSchema.safeParse({
    serviceAreaIds: formData.getAll("serviceAreaIds"),
    primaryId: formData.get("primaryId"),
  });
  if (!parsed.success) {
    return {
      status: "error",
      message: "Choose your localities and select one as your primary locality.",
    };
  }

  const { supabase } = await requireCookSession();
  const { error } = await supabase.rpc("update_cook_localities", {
    p_service_area_ids: parsed.data.serviceAreaIds,
    p_primary_service_area_id: parsed.data.primaryId,
  });
  if (error) {
    return {
      status: "error",
      message:
        "We couldn't save your localities. Refresh the page and try again.",
    };
  }

  revalidatePath("/cook/availability");
  revalidatePath("/admin/workforce");
  return { status: "success", message: "Your localities are updated." };
}
