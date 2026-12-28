import { redirect } from "next/navigation";
import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

export async function requireCookApplicantSession() {
  const supabase = await createClient();
  const { data: userResult, error: userError } = await supabase.auth.getUser();

  if (isAuthSessionMissingError(userError)) redirect("/cook/login");

  if (userError) {
    if (
      userError instanceof TypeError ||
      userError.name === "AuthRetryableFetchError"
    ) {
      throw new Error(
        "Unable to verify your cook session. Check that the local Supabase services are running.",
        { cause: userError },
      );
    }
    throw new Error("Unable to verify your cook session.", {
      cause: userError,
    });
  }

  if (!userResult.user) redirect("/cook/login");

  const { data: application, error: applicationError } = await supabase
    .from("cook_applications")
    .select("user_id, full_name, status, rejection_reason")
    .eq("user_id", userResult.user.id)
    .maybeSingle();

  if (applicationError) {
    throw new Error("Unable to load your cook application.", {
      cause: applicationError,
    });
  }
  if (!application) redirect("/cook/login?access=denied");

  return { supabase, userId: userResult.user.id, application };
}

export async function requireCookSession() {
  const session = await requireCookApplicantSession();
  if (session.application.status !== "approved") {
    redirect("/cook/application-status");
  }

  const { data: profile, error } = await session.supabase
    .from("cook_profiles")
    .select(
      "id, display_name, supported_cuisines, can_cook_non_veg, experience_years, bio, service_postal_codes, available_weekdays, available_from, available_to, evening_available_from, evening_available_to, primary_service_area_id, is_active, created_at",
    )
    .eq("id", session.userId)
    .eq("is_active", true)
    .maybeSingle();

  if (error) {
    throw new Error("Unable to verify your approved cook profile.", {
      cause: error,
    });
  }
  if (!profile) {
    throw new Error(
      "Your application is approved, but your active cook profile is unavailable. Contact RasoiGo support.",
    );
  }

  return { ...session, profile };
}
