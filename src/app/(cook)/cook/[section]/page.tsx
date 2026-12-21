import { notFound } from "next/navigation";
import { CookEarnings } from "@/components/portals/cook-earnings";
import { CookProfileSettings } from "@/components/portals/cook-profile-settings";
import { CookSkillsSettings } from "@/components/portals/cook-skills-settings";
import { CookAvailabilitySettings } from "@/components/portals/cook-availability-settings";
import { CookBookingSupport } from "@/components/portals/cook-booking-support";
import { PortalShell } from "@/components/portals/portal-shell";
import { requireCookSession } from "@/lib/supabase/cook-session";

const cookSections = new Set([
  "profile",
  "skills",
  "availability",
  "booking-requests",
  "earnings",
]);

export default async function CookSection({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;

  if (!cookSections.has(section)) {
    notFound();
  }

  const { profile } = await requireCookSession();

  if (section === "profile") {
    return (
      <PortalShell kind="cook" section="profile">
        <CookProfileSettings profile={profile} />
      </PortalShell>
    );
  }

  if (section === "skills") {
    return (
      <PortalShell kind="cook" section="skills">
        <CookSkillsSettings profile={profile} />
      </PortalShell>
    );
  }

  if (section === "availability") {
    return (
      <PortalShell kind="cook" section="availability">
        <CookAvailabilitySettings profile={profile} />
      </PortalShell>
    );
  }

  if (section === "earnings") {
    return <CookEarnings />;
  }

  if (section === "booking-requests") {
    return <CookBookingSupport />;
  }

  return <PortalShell kind="cook" section={section} />;
}
