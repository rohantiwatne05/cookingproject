import Link from "next/link";
import { BadgeCheck, Clock3, ShieldAlert } from "lucide-react";
import { PortalShell } from "@/components/portals/portal-shell";
import { requireCookApplicantSession } from "@/lib/supabase/cook-session";

const statusContent = {
  pending: {
    title: "Your application is being reviewed",
    message:
      "Your profile is not active yet. We’ll show your cook schedule here after the RasoiGo team approves your application.",
  },
  approved: {
    title: "Your cook profile is approved",
    message: "Your schedule and confirmed customer visits are ready to view.",
  },
  rejected: {
    title: "Your application was not approved",
    message:
      "Your profile is not active. Contact RasoiGo if you have questions about the review.",
  },
} as const;

export default async function CookApplicationStatusPage() {
  const { application } = await requireCookApplicantSession();
  const status =
    application.status === "approved"
      ? statusContent.approved
      : application.status === "rejected"
        ? statusContent.rejected
        : statusContent.pending;

  return (
    <PortalShell kind="cook" section="application-status">
      <div className="border-border bg-card mt-8 max-w-3xl rounded-[2rem] border p-6 shadow-[0_16px_50px_rgba(43,33,24,0.07)] sm:p-9">
        <span
          className={`grid size-12 place-items-center rounded-full ${
            application.status === "approved"
              ? "bg-sage-soft text-primary"
              : application.status === "rejected"
                ? "bg-clay-soft text-accent"
                : "bg-sun-soft text-warning-foreground"
          }`}
        >
          {application.status === "approved" ? (
            <BadgeCheck size={23} aria-hidden="true" />
          ) : application.status === "rejected" ? (
            <ShieldAlert size={23} aria-hidden="true" />
          ) : (
            <Clock3 size={23} aria-hidden="true" />
          )}
        </span>
        <p className="text-accent mt-5 text-sm font-bold tracking-wide capitalize">
          {application.status} application
        </p>
        <h2 className="mt-2 font-serif text-3xl sm:text-4xl">{status.title}</h2>
        <p className="text-muted-foreground mt-3 max-w-2xl leading-relaxed">
          {status.message}
        </p>
        {application.status === "rejected" && application.rejection_reason && (
          <p className="border-accent/20 bg-clay-soft/30 mt-5 rounded-xl border p-4 leading-relaxed">
            <span className="font-semibold">Review note:</span>{" "}
            {application.rejection_reason}
          </p>
        )}
        {application.status === "approved" && (
          <Link
            href="/cook/dashboard"
            className="bg-primary text-on-primary mt-6 inline-flex rounded-full px-5 py-3 font-bold"
          >
            View cook schedule
          </Link>
        )}
        {application.status === "pending" && (
          <div className="border-border mt-7 border-t pt-6">
            <p className="text-sm font-bold">What happens next?</p>
            <ol className="text-muted-foreground mt-3 grid gap-3 text-sm sm:grid-cols-3">
              <li className="bg-background rounded-xl p-4">
                <span className="text-primary font-bold">1.</span> Admin reviews
                your details
              </li>
              <li className="bg-background rounded-xl p-4">
                <span className="text-primary font-bold">2.</span> Your profile
                becomes active
              </li>
              <li className="bg-background rounded-xl p-4">
                <span className="text-primary font-bold">3.</span> Confirmed
                visits appear here
              </li>
            </ol>
          </div>
        )}
      </div>
    </PortalShell>
  );
}
