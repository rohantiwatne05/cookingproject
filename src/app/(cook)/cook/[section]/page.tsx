import { notFound } from "next/navigation";
import { CookEarnings } from "@/components/portals/cook-earnings";
import { CookProfileSettings } from "@/components/portals/cook-profile-settings";
import { CookSkillsSettings } from "@/components/portals/cook-skills-settings";
import { CookAvailabilitySettings } from "@/components/portals/cook-availability-settings";
import { CookBookingSupport } from "@/components/portals/cook-booking-support";
import { CookCompletedVisits } from "@/components/portals/cook-completed-visits";
import { PortalShell } from "@/components/portals/portal-shell";
import { requireCookSession } from "@/lib/supabase/cook-session";

const cookSections = new Set([
  "profile",
  "skills",
  "availability",
  "booking-requests",
  "earnings",
  "completed-visits",
]);

export default async function CookSection({
  params,
  searchParams,
}: {
  params: Promise<{ section: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { section } = await params;

  if (!cookSections.has(section)) {
    notFound();
  }

  const { profile, supabase, userId } = await requireCookSession();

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

  if (section === "completed-visits") {
    return (
      <CookCompletedVisits
        supabase={supabase}
        userId={userId}
        searchParams={searchParams}
      />
    );
  }

  return <PortalShell kind="cook" section={section} />;
}
