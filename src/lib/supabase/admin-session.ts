import { redirect } from "next/navigation";
import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { isAdminPhone } from "@/lib/validation/admin-phone";
import { validateEnvironment } from "@/lib/validation/environment";

export function isAdminEmail(email: string | null | undefined) {
  if (!email) return false;

  const configuredEmails = validateEnvironment()
    .ADMIN_EMAILS?.split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);

  return configuredEmails?.includes(email.toLowerCase()) ?? false;
}

export async function requireAdminSession() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();

  if (isAuthSessionMissingError(error)) redirect("/admin/login");

  if (error) {
    if (
      error instanceof TypeError ||
      error.name === "AuthRetryableFetchError"
    ) {
      throw new Error(
        "Unable to verify the admin session. Check that the local Supabase services are running.",
        { cause: error },
      );
    }
    throw new Error("Unable to verify the admin session.", { cause: error });
  }

  if (!data.user) redirect("/admin/login");
  if (
    !(data.user.email_confirmed_at && isAdminEmail(data.user.email)) &&
    !(data.user.phone_confirmed_at && isAdminPhone(data.user.phone))
  ) {
    redirect("/admin/login?access=denied");
  }

  return { admin: createAdminClient(), userId: data.user.id };
}
