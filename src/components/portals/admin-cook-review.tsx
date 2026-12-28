import { CookApplicationDecision } from "@/components/portals/cook-application-decision";
import { PortalShell } from "@/components/portals/portal-shell";
import { AdminCookDocuments } from "@/components/portals/admin-cook-documents";
import { listPendingCookApplications } from "@/lib/database/cook-applications";
import type { CookApplication } from "@/lib/database/cook-applications";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

const weekdayNames = [
  "",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

function ApplicationDetails({ application }: { application: CookApplication }) {
  return (
    <article className="border-border bg-background rounded-2xl border p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-accent text-xs font-bold tracking-wider uppercase">
            Submitted{" "}
            {new Intl.DateTimeFormat("en-IN", {
              dateStyle: "medium",
              timeZone: "Asia/Kolkata",
            }).format(new Date(application.created_at))}
          </p>
          <h2 className="mt-2 font-serif text-2xl">{application.full_name}</h2>
        </div>
        <span className="bg-muted text-primary rounded-full px-3 py-2 text-sm font-semibold">
          Pending review
        </span>
      </div>

      <dl className="mt-5 grid gap-x-8 gap-y-4 sm:grid-cols-2">
        {application.email && (
          <div>
            <dt className="text-muted-foreground text-xs font-semibold uppercase">
              Email
            </dt>
            <dd className="mt-1 break-all">
              <a
                className="text-primary underline underline-offset-4"
                href={`mailto:${application.email}`}
              >
                {application.email}
              </a>
            </dd>
          </div>
        )}
        <div>
          <dt className="text-muted-foreground text-xs font-semibold uppercase">
            Contact verification
          </dt>
          <dd className="mt-1">
            {application.phone_verified_at
              ? "Phone confirmed"
              : application.email_verified_at
                ? "Email confirmed"
                : "Awaiting confirmation"}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground text-xs font-semibold uppercase">
            Phone
          </dt>
          <dd className="mt-1">
            <a
              className="text-primary underline underline-offset-4"
              href={`tel:${application.phone}`}
            >
              {application.phone}
            </a>
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground text-xs font-semibold uppercase">
            Cuisines
          </dt>
          <dd className="mt-1 leading-relaxed">
            {application.supported_cuisines.join(", ")}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground text-xs font-semibold uppercase">
            Non-vegetarian cooking
          </dt>
          <dd className="mt-1">
            {application.can_cook_non_veg
              ? "Can prepare non-veg dishes"
              : "Vegetarian cooking only"}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground text-xs font-semibold uppercase">
            Service PIN codes
          </dt>
          <dd className="mt-1">
            {application.service_postal_codes.join(", ")}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground text-xs font-semibold uppercase">
            Weekly availability
          </dt>
          <dd className="mt-1 leading-relaxed">
            {application.available_weekdays
              .map((day) => weekdayNames[day])
              .join(", ")}
            <br />
            {application.available_from.slice(0, 5)}–
            {application.available_to.slice(0, 5)} IST
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground text-xs font-semibold uppercase">
            Cooking experience
          </dt>
          <dd className="mt-1">
            {application.experience_years === null
              ? "Not provided"
              : `${application.experience_years} ${
                  application.experience_years === 1 ? "year" : "years"
                }`}
          </dd>
        </div>
        {application.bio && (
          <div className="sm:col-span-2">
            <dt className="text-muted-foreground text-xs font-semibold uppercase">
              Introduction
            </dt>
            <dd className="mt-1 max-w-3xl leading-relaxed">
              {application.bio}
            </dd>
          </div>
        )}
      </dl>

      <CookApplicationDecision
        userId={application.user_id}
        contactVerified={
          application.email_verified_at !== null ||
          application.phone_verified_at !== null
        }
      />
    </article>
  );
}

export async function AdminCookReview({
  admin,
}: {
  admin: SupabaseClient<Database>;
}) {
  const applicationsResult = await listPendingCookApplications(admin);

  if (applicationsResult.error) {
    throw new Error("Unable to load pending cook applications.", {
      cause: applicationsResult.error,
    });
  }

  const applications = applicationsResult.data ?? [];

  return (
    <PortalShell kind="admin" section="cook-verification">
      <p className="text-muted-foreground mt-8 max-w-2xl leading-relaxed">
        Check each cook’s contact details, service areas, cuisines, experience,
        and weekly availability before approving or rejecting the application.
      </p>
      {applications.length === 0 ? (
        <div className="border-border bg-background mt-8 rounded-2xl border border-dashed p-6">
          <p className="font-semibold">No applications need review</p>
          <p className="text-muted-foreground mt-2 leading-relaxed">
            New cook registrations will appear here after their accounts are
            created.
          </p>
        </div>
      ) : (
        <ol className="mt-8 space-y-4">
          {applications.map((application) => (
            <li key={application.user_id}>
              <ApplicationDetails application={application} />
            </li>
          ))}
        </ol>
      )}
      <AdminCookDocuments admin={admin} />
    </PortalShell>
  );
}
