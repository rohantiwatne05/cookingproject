"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isAdminEmail } from "@/lib/supabase/admin-session";
import { type PortalLoginState } from "@/app/actions/cook-login";
import { customerLoginSchema } from "@/lib/validation/customer-login";

export async function signInAdmin(
  _previousState: PortalLoginState,
  formData: FormData,
): Promise<PortalLoginState> {
  const parsed = customerLoginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return {
      message: "Check the highlighted fields and try again.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const supabase = await createClient();
  let result;

  try {
    result = await supabase.auth.signInWithPassword(parsed.data);
  } catch (error) {
    if (
      error instanceof TypeError ||
      (error instanceof Error && error.name === "AuthRetryableFetchError")
    ) {
      return {
        message:
          "Could not reach local Supabase. Check that Docker and the Supabase services are running, then try again.",
      };
    }
    throw error;
  }

  if (result.error) {
    if (result.error.code === "email_not_confirmed") {
      return { message: "Confirm your email address before signing in." };
    }
    if (result.error.code === "over_request_rate_limit") {
      return { message: "Too many sign-in attempts. Wait a little and retry." };
    }
    return {
      message: "Email or password is incorrect. Check your details and retry.",
    };
  }

  if (!result.data.session) {
    return { message: "We couldn't start your session. Please try again." };
  }

  if (
    !result.data.user.email_confirmed_at ||
    !isAdminEmail(result.data.user.email)
  ) {
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) {
      throw new Error("Unable to close this non-admin session.", {
        cause: error,
      });
    }
    return {
      message:
        "This account is not on the admin allowlist. Ask an administrator to add its email to ADMIN_EMAILS.",
    };
  }

  redirect("/admin/cook-verification");
}
