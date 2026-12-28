import { z } from "zod";

const environmentSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url().optional(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1).optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z.string().min(1).optional(),
  ),
  ADMIN_EMAILS: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z.string().optional(),
  ),
  ADMIN_PHONES: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z.string().optional(),
  ),
  EMAIL_OTP_ENABLED: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z.enum(["true", "false"]).optional(),
  ),
  LEGACY_PHONE_OTP_ENABLED: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z.enum(["true", "false"]).optional(),
  ),
});

export function validateEnvironment(
  environment: Record<string, string | undefined> = process.env,
) {
  const parsed = environmentSchema.safeParse(environment);
  if (!parsed.success) {
    throw new Error(
      `Invalid environment configuration: ${z.prettifyError(parsed.error)}`,
    );
  }
  return parsed.data;
}
