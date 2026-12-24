"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { isAdminEmail } from "@/lib/supabase/admin-session";
import { cookApplicationSchema } from "@/lib/validation/cook-application";
import { customerPhoneRegistrationSchema } from "@/lib/validation/phone-auth";
import { validateEnvironment } from "@/lib/validation/environment";

const roleSchema = z.enum(["customer", "cook", "admin"]);
const flowSchema = z.enum(["login", "register"]);
const emailSchema = z
  .string()
  .trim()
  .pipe(z.email().max(254))
  .transform((email) => email.toLowerCase());
const tokenSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/);

export type EmailAuthState = {
  status?: "sent" | "error" | "success";
  email?: string;
  message?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  formKey?: number;
  formValues?: Record<string, string[]>;
  redirectTo?:
    | "/customer/profile"
    | "/customer/dashboard"
    | "/cook/dashboard"
    | "/cook/application-status"
    | "/admin/cook-verification";
};

function isRetryable(error: unknown) {
  return (
    error instanceof TypeError ||
    (error instanceof Error && error.name === "AuthRetryableFetchError")
  );
}

function unavailable(): EmailAuthState {
  return {
    status: "error",
    message: "We couldn't reach the sign-in service. Please try again.",
  };
}

export async function sendEmailOtp(
  roleInput: unknown,
  flowInput: unknown,
  _previousState: EmailAuthState,
  formData: FormData,
): Promise<EmailAuthState> {
  if (validateEnvironment().EMAIL_OTP_ENABLED !== "true") {
    return { status: "error", message: "Email sign-in is not available yet." };
  }

  const role = roleSchema.safeParse(roleInput);
  const flow = flowSchema.safeParse(flowInput);
  const email = emailSchema.safeParse(formData.get("email"));
  if (
    !role.success ||
    !flow.success ||
    (role.data === "admin" && flow.data === "register")
  ) {
    return { status: "error", message: "This sign-in request is invalid." };
  }
  if (!email.success) {
    return {
      status: "error",
      message: "Enter a valid email address.",
      fieldErrors: { email: ["Enter a valid email address."] },
    };
  }

  let metadata: Record<string, unknown> | undefined;
  if (flow.data === "register" && role.data === "customer") {
    const parsed = customerPhoneRegistrationSchema.safeParse({
      fullName: formData.get("fullName"),
      phone: formData.get("phone"),
    });
    if (!parsed.success) {
      return {
        status: "error",
        message: "Check the highlighted fields and try again.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }
    metadata = {
      account_type: "customer",
      full_name: parsed.data.fullName,
      contact_phone: parsed.data.phone,
    };
  } else if (flow.data === "register" && role.data === "cook") {
    const parsed = cookApplicationSchema.safeParse({
      fullName: formData.get("fullName"),
      phone: formData.get("phone"),
      supportedCuisines: formData.getAll("supportedCuisines"),
      canCookNonVeg: formData.get("canCookNonVeg"),
      servicePostalCodes: formData.get("servicePostalCodes"),
      availableWeekdays: formData.getAll("availableWeekdays"),
      availableFrom: formData.get("availableFrom"),
      availableTo: formData.get("availableTo"),
      experienceYears: formData.get("experienceYears"),
      bio: formData.get("bio") ?? "",
    });
    if (!parsed.success) {
      return {
        status: "error",
        message: "Check the highlighted fields and try again.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }
    metadata = {
      account_type: "cook",
      full_name: parsed.data.fullName,
      phone: parsed.data.phone,
      supported_cuisines: parsed.data.supportedCuisines,
      can_cook_non_veg: parsed.data.canCookNonVeg,
      service_postal_codes: parsed.data.servicePostalCodes,
      available_weekdays: parsed.data.availableWeekdays,
      available_from: parsed.data.availableFrom,
      available_to: parsed.data.availableTo,
      experience_years: parsed.data.experienceYears ?? null,
      bio: parsed.data.bio,
    };
  }

  const sentMessage =
    "If this request is eligible, a sign-in code will be sent to your email.";
  if (role.data === "admin" && !isAdminEmail(email.data)) {
    return { status: "sent", email: email.data, message: sentMessage };
  }

  const supabase = await createClient();
  let result;
  try {
    result = await supabase.auth.signInWithOtp({
      email: email.data,
      options: {
        shouldCreateUser: flow.data === "register",
        ...(metadata ? { data: metadata } : {}),
      },
    });
  } catch (error) {
    if (isRetryable(error)) return unavailable();
    throw error;
  }
  if (result.error) {
    if (
      result.error.code === "over_request_rate_limit" ||
      result.error.code === "over_email_send_rate_limit"
    ) {
      return {
        status: "error",
        message: "Too many code requests. Wait a little before trying again.",
      };
    }
    if (
      result.error.code !== "signup_disabled" &&
      result.error.code !== "otp_disabled" &&
      result.error.code !== "user_not_found"
    ) {
      return {
        status: "error",
        message: "We couldn't send a code. Please try again.",
      };
    }
  }
  return { status: "sent", email: email.data, message: sentMessage };
}

export async function resendEmailOtp(
  roleInput: unknown,
  previousState: EmailAuthState,
  formData: FormData,
): Promise<EmailAuthState> {
  return sendEmailOtp(roleInput, "login", previousState, formData);
}

async function closeSession(
  supabase: Awaited<ReturnType<typeof createClient>>,
) {
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error) {
    throw new Error("Unable to close this unauthorized session.", {
      cause: error,
    });
  }
}

export async function verifyEmailOtp(
  roleInput: unknown,
  flowInput: unknown,
  _previousState: EmailAuthState,
  formData: FormData,
): Promise<EmailAuthState> {
  if (validateEnvironment().EMAIL_OTP_ENABLED !== "true") {
    return { status: "error", message: "Email sign-in is not available yet." };
  }

  const role = roleSchema.safeParse(roleInput);
  const flow = flowSchema.safeParse(flowInput);
  const email = emailSchema.safeParse(formData.get("email"));
  const token = tokenSchema.safeParse(formData.get("token"));
  if (
    !role.success ||
    !flow.success ||
    !email.success ||
    !token.success ||
    (role.data === "admin" && flow.data === "register")
  ) {
    return {
      status: "error",
      message: "Enter the 6-digit code sent to your email.",
    };
  }

  const supabase = await createClient();
  let result;
  try {
    result = await supabase.auth.verifyOtp({
      email: email.data,
      token: token.data,
      type: "email",
    });
  } catch (error) {
    if (isRetryable(error)) return unavailable();
    throw error;
  }
  if (result.error) {
    return {
      status: "error",
      message:
        result.error.code === "over_request_rate_limit"
          ? "Too many code attempts. Wait a little before trying again."
          : "That code is invalid or has expired. Request a new one and try again.",
    };
  }
  if (!result.data.session || !result.data.user) {
    return {
      status: "error",
      message: "We couldn't start your session. Please try again.",
    };
  }

  const user = result.data.user;
  if (
    !user.email_confirmed_at ||
    !user.email ||
    user.email.toLowerCase() !== email.data
  ) {
    await closeSession(supabase);
    return {
      status: "error",
      message: "We couldn't verify this account. Please try again.",
    };
  }

  if (role.data === "admin") {
    if (!isAdminEmail(user.email)) {
      await closeSession(supabase);
      return {
        status: "error",
        message: "We couldn't verify this account. Please try again.",
      };
    }
    return { status: "success", redirectTo: "/admin/cook-verification" };
  }

  if (role.data === "customer") {
    const { data: profile, error } = await supabase
      .from("customer_profiles")
      .select("user_id")
      .eq("user_id", user.id)
      .maybeSingle();
    if (error) {
      await closeSession(supabase);
      throw new Error("Unable to verify your customer account.", {
        cause: error,
      });
    }
    if (!profile) {
      await closeSession(supabase);
      return {
        status: "error",
        message: "We couldn't verify this account. Please try again.",
      };
    }
    return {
      status: "success",
      redirectTo:
        flow.data === "register" ? "/customer/profile" : "/customer/dashboard",
    };
  }

  const { data: application, error } = await supabase
    .from("cook_applications")
    .select("status")
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) {
    await closeSession(supabase);
    throw new Error("Unable to verify your cook application.", {
      cause: error,
    });
  }
  if (!application) {
    await closeSession(supabase);
    return {
      status: "error",
      message: "We couldn't verify this account. Please try again.",
    };
  }
  return {
    status: "success",
    redirectTo:
      application.status === "approved"
        ? "/cook/dashboard"
        : "/cook/application-status",
  };
}
