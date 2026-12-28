import { PortalLoginForm } from "@/components/auth/portal-login-form";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { validateEnvironment } from "@/lib/validation/environment";
import { connection } from "next/server";

export default async function AdminLoginPage() {
  await connection();
  const environment = validateEnvironment();
  return (
    <>
      <SiteHeader />
      <main className="mx-auto min-h-[65vh] max-w-7xl px-5 py-12 md:px-8 md:py-20">
        <PortalLoginForm
          portal="admin"
          emailOtpEnabled={environment.EMAIL_OTP_ENABLED === "true"}
          legacyPhoneOtpEnabled={environment.LEGACY_PHONE_OTP_ENABLED === "true"}
        />
      </main>
      <SiteFooter />
    </>
  );
}
