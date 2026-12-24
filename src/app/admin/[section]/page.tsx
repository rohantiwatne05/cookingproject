import { notFound, redirect } from "next/navigation";
import { AdminCustomers } from "@/components/portals/admin-customers";
import { AdminBookings } from "@/components/portals/admin-bookings";
import { AdminPayoutSettings } from "@/components/portals/admin-payout-settings";
import { AdminServicePricing } from "@/components/portals/admin-service-pricing";
import { AdminRisePricing } from "@/components/portals/admin-rise-pricing";
import { AdminRecordPayout } from "@/components/portals/admin-record-payout";
import { AdminServiceAreas } from "@/components/portals/admin-service-areas";
import { AdminSupportRequests } from "@/components/portals/admin-support-requests";
import { AdminCompletedVisits } from "@/components/portals/admin-completed-visits";
import { AdminCookDirectory } from "@/components/portals/admin-cook-directory";
import { AdminCookReview } from "@/components/portals/admin-cook-review";
import { PortalShell } from "@/components/portals/portal-shell";
import { requireAdminSession } from "@/lib/supabase/admin-session";
import { getServiceBasePrices } from "@/lib/service-pricing-settings";
import { getRiseHourlyRates } from "@/lib/rise-pricing-settings";

const adminSections = new Set([
  "overview",
  "customers",
  "cooks",
  "cook-verification",
  "bookings",
  "subscriptions",
  "payments",
  "pricing",
  "service-areas",
  "reports",
  "support-requests",
  "completed-visits",
]);

export default async function AdminSection({
  params,
  searchParams,
}: {
  params: Promise<{ section: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { section } = await params;

  if (!adminSections.has(section)) {
    notFound();
  }

  if (section === "overview") redirect("/admin");
  if (section === "reports") redirect("/admin/support-requests");

  const { admin } = await requireAdminSession();

  if (section === "customers") {
    return <AdminCustomers admin={admin} searchParams={searchParams} />;
  }

  if (section === "cook-verification") {
    return <AdminCookReview admin={admin} />;
  }

  if (section === "cooks") {
    return <AdminCookDirectory admin={admin} />;
  }

  if (section === "bookings") {
    return (
      <AdminBookings
        admin={admin}
        section="bookings"
        searchParams={searchParams}
      />
    );
  }

  if (section === "subscriptions") {
    return (
      <AdminBookings
        admin={admin}
        section="subscriptions"
        searchParams={searchParams}
      />
    );
  }

  if (section === "service-areas") {
    return <AdminServiceAreas admin={admin} />;
  }

  if (section === "pricing") {
    const [initialPrices, riseRates] = await Promise.all([
      getServiceBasePrices(admin),
      getRiseHourlyRates(admin),
    ]);

    return (
      <PortalShell kind="admin" section="pricing">
        <p className="text-muted-foreground mt-8 max-w-2xl leading-relaxed">
          Configure the launch base price for 60-minute visits. Longer cooking
          sessions are priced proportionally; existing comparison prices are
          unchanged.
        </p>
        <AdminServicePricing initialPrices={initialPrices} />
        <AdminRisePricing rates={riseRates} />
      </PortalShell>
    );
  }

  if (section === "payments") {
    const [settingResult, cooksResult] = await Promise.all([
      admin
        .from("platform_settings")
        .select("numeric_value")
        .eq("key", "cook_payout_percentage")
        .single(),
      admin
        .from("cook_profiles")
        .select("id, display_name")
        .eq("is_active", true)
        .order("display_name"),
    ]);
    const { data, error } = settingResult;
    if (error) {
      throw new Error("Unable to load payout settings.", { cause: error });
    }
    if (cooksResult.error) {
      throw new Error("Unable to load cooks for payouts.", {
        cause: cooksResult.error,
      });
    }

    return (
      <PortalShell kind="admin" section="payments">
        <p className="text-muted-foreground mt-8 max-w-2xl leading-relaxed">
          Configure the share of completed visit value paid to assigned cooks.
          This changes future earnings calculations; no settlement is processed
          yet.
        </p>
        <div className="grid gap-6 xl:grid-cols-2">
          <AdminPayoutSettings initialPercentage={Number(data.numeric_value)} />
          <AdminRecordPayout cooks={cooksResult.data ?? []} />
        </div>
      </PortalShell>
    );
  }

  if (section === "support-requests") {
    return <AdminSupportRequests admin={admin} />;
  }

  if (section === "completed-visits") {
    return <AdminCompletedVisits admin={admin} searchParams={searchParams} />;
  }

  return <PortalShell kind="admin" section={section} />;
}
