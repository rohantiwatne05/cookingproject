import { notFound } from "next/navigation";
import { CookEarnings } from "@/components/portals/cook-earnings";
import { CookProfileSettings } from "@/components/portals/cook-profile-settings";
import { CookSkillsSettings } from "@/components/portals/cook-skills-settings";
import { CookAvailabilitySettings } from "@/components/portals/cook-availability-settings";
import { CookServiceAreaSettings } from "@/components/portals/cook-service-area-settings";
import { CookBookingSupport } from "@/components/portals/cook-booking-support";
import { CookCompletedVisits } from "@/components/portals/cook-completed-visits";
import { CookDocuments } from "@/components/portals/cook-documents";
import { CookLeave } from "@/components/portals/cook-leave";
import { PortalShell } from "@/components/portals/portal-shell";
import { requireCookSession } from "@/lib/supabase/cook-session";
import { listServiceAreas } from "@/lib/database/service-areas";
import { loadLeavePages } from "@/lib/database/leave";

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
    const { data: documents, error } = await supabase
      .from("cook_documents")
      .select("kind, status, expires_on, review_note")
      .eq("cook_id", userId)
      .eq("is_current", true);
    if (error) {
      throw new Error("Unable to load your verification documents.", {
        cause: error,
      });
    }
    return (
      <PortalShell kind="cook" section="profile">
        <CookProfileSettings profile={profile} />
        <CookDocuments documents={documents} />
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
    const [areas, coverage, leave] = await Promise.all([
      listServiceAreas(),
      supabase
        .from("cook_service_areas")
        .select("service_area_id")
        .eq("cook_id", userId),
      loadLeavePages(
        (from, to) => supabase.from("cook_leave_requests").select("*").eq("cook_id", userId)
          .order("created_at", { ascending: false }).order("id").range(from, to),
        "your leave requests",
      ),
    ]);
    if (coverage.error) {
      throw new Error("Unable to load your selected localities.", {
        cause: coverage.error,
      });
    }
    return (
      <PortalShell kind="cook" section="availability">
        <CookAvailabilitySettings profile={profile} />
        <CookServiceAreaSettings
          areas={areas}
          selectedIds={coverage.data.map((item) => item.service_area_id)}
          primaryId={profile.primary_service_area_id}
        />
        <CookLeave requests={leave} />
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
        searchParams={searchParams}
      />
    );
  }

  return <PortalShell kind="cook" section={section} />;
}
