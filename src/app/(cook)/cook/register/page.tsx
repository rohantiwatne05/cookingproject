import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { CookRegistrationForm } from "@/components/auth/cook-registration-form";
import { validateEnvironment } from "@/lib/validation/environment";
import { connection } from "next/server";

export default async function CookRegistrationPage() {
  await connection();
  const emailOtpEnabled = validateEnvironment().EMAIL_OTP_ENABLED === "true";
  return (
    <>
      <SiteHeader />
      <main className="mx-auto min-h-[65vh] max-w-7xl px-5 py-12 md:px-8 md:py-20">
        <CookRegistrationForm emailOtpEnabled={emailOtpEnabled} />
      </main>
      <SiteFooter />
    </>
  );
}
