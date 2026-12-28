import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { AdminCustomers } from "@/components/portals/admin-customers";
import { AdminBookings } from "@/components/portals/admin-bookings";
import { AdminPayoutSettings } from "@/components/portals/admin-payout-settings";
import { AdminServicePricing } from "@/components/portals/admin-service-pricing";
import { AdminMonthlyPackagePricing } from "@/components/portals/admin-monthly-package-pricing";
import { AdminServiceDurations } from "@/components/portals/admin-service-durations";
import { getServiceDurationOptions } from "@/lib/service-durations";
import { AdminRisePricing } from "@/components/portals/admin-rise-pricing";
import { AdminRecordPayout } from "@/components/portals/admin-record-payout";
import { AdminHistoricalReconciliation } from "@/components/portals/admin-historical-reconciliation";
import { AdminOccurrencePayoutReview } from "@/components/portals/admin-occurrence-payout-review";
import { AdminServiceAreas } from "@/components/portals/admin-service-areas";
import { AdminSupportRequests } from "@/components/portals/admin-support-requests";
import { AdminCompletedVisits } from "@/components/portals/admin-completed-visits";
import { AdminCookDirectory } from "@/components/portals/admin-cook-directory";
import { AdminCookReview } from "@/components/portals/admin-cook-review";
import { AdminWorkforce } from "@/components/portals/admin-workforce";
import { AdminLeave } from "@/components/portals/admin-leave";
import { PortalShell } from "@/components/portals/portal-shell";
import { requireAdminSession } from "@/lib/supabase/admin-session";
import { getServiceBasePrices } from "@/lib/service-pricing-settings";
import { getRiseHourlyRates } from "@/lib/rise-pricing-settings";

const adminSections = new Set([
  "overview",
  "customers",
  "cooks",
  "workforce",
  "leave",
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

  if (section === "workforce") {
    return <AdminWorkforce admin={admin} searchParams={searchParams} />;
  }

  if (section === "leave") return <AdminLeave admin={admin} />;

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
    const [initialPrices, riseRates, durationOptions, packagePricing] =
      await Promise.all([
        getServiceBasePrices(admin),
        getRiseHourlyRates(admin),
        getServiceDurationOptions(admin),
        admin.rpc("get_monthly_package_pricing"),
      ]);
    if (packagePricing.error || packagePricing.data.length !== 2) {
      throw new Error("Unable to load monthly package pricing.", {
        cause: packagePricing.error,
      });
    }

    return (
      <PortalShell kind="admin" section="pricing">
        <p className="text-muted-foreground mt-8 max-w-2xl leading-relaxed">
          Configure the launch base price for 60-minute visits. Longer cooking
          sessions are priced proportionally; existing comparison prices are
          unchanged.
        </p>
        <AdminServicePricing initialPrices={initialPrices} />
        <AdminMonthlyPackagePricing settings={packagePricing.data} />
        <AdminServiceDurations options={durationOptions} />
        <AdminRisePricing rates={riseRates} />
      </PortalShell>
    );
  }

  if (section === "payments") {
    const paymentParams = await searchParams;
    const rawPage = Number(paymentParams.reviewPage);
    const reviewPage =
      Number.isSafeInteger(rawPage) && rawPage > 0
        ? Math.min(rawPage, 100000)
        : 1;
    const rawOccurrencePage = Number(paymentParams.occurrencePage);
    const occurrencePage = Number.isSafeInteger(rawOccurrencePage) && rawOccurrencePage > 0
      ? Math.min(rawOccurrencePage, 100000)
      : 1;
    const [settingResult, cooksResult, visitsResult, historicalResult, occurrenceResult, reconciliationResult] =
      await Promise.all([
        admin
          .from("platform_settings")
          .select("numeric_value")
          .eq("key", "cook_payout_percentage")
          .single(),
        admin
          .from("cook_profiles")
          .select("id, display_name")
          .order("display_name"),
        admin.rpc("unpaid_cook_payout_visits"),
        admin
          .rpc("historical_visits_for_reconciliation", {}, { count: "exact" })
          .range((reviewPage - 1) * 20, reviewPage * 20 - 1),
        admin
          .rpc("admin_occurrence_payout_review", {}, { count: "exact" })
          .order("service_date", { ascending: false })
          .order("occurrence_id")
          .range((occurrencePage - 1) * 20, occurrencePage * 20 - 1),
        admin.rpc("admin_occurrence_payout_reconciliation"),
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
    if (visitsResult.error) {
      throw new Error("Unable to load unpaid visits.", {
        cause: visitsResult.error,
      });
    }
    if (historicalResult.error) {
      throw new Error("Unable to load historical visits for reconciliation.", {
        cause: historicalResult.error,
      });
    }
    if (occurrenceResult.error || reconciliationResult.error) {
      throw new Error("Unable to load individual visit earnings review.", {
        cause: occurrenceResult.error ?? reconciliationResult.error,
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
          <AdminRecordPayout
            cooks={cooksResult.data ?? []}
            visits={visitsResult.data ?? []}
          />
        </div>
        <AdminHistoricalReconciliation
          visits={historicalResult.data ?? []}
          cooks={cooksResult.data ?? []}
        />
        <AdminOccurrencePayoutReview
          rows={occurrenceResult.data}
          counts={reconciliationResult.data}
          page={occurrencePage}
          total={occurrenceResult.count ?? 0}
        />
        {(historicalResult.count ?? 0) > 20 && (
          <nav
            aria-label="Historical review pages"
            className="mt-4 flex gap-4 text-sm"
          >
            {reviewPage > 1 && (
              <Link
                href={`/admin/payments?reviewPage=${reviewPage - 1}`}
                className="text-primary underline"
              >
                Previous
              </Link>
            )}
            <span>
              Page {reviewPage} of{" "}
              {Math.ceil((historicalResult.count ?? 0) / 20)}
            </span>
            {reviewPage * 20 < (historicalResult.count ?? 0) && (
              <Link
                href={`/admin/payments?reviewPage=${reviewPage + 1}`}
                className="text-primary underline"
              >
                Next
              </Link>
            )}
          </nav>
        )}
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
