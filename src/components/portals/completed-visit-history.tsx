import Link from "next/link";
import {
  CalendarDays,
  ChefHat,
  CircleCheck,
  Clock3,
  Users,
} from "lucide-react";
import type { CompletedVisitHistoryItem } from "@/lib/database/completed-visits";
import { formatIndianRupees } from "@/lib/pricing";

function formatServiceDate(date: string) {
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(new Date(`${date}T00:00:00+05:30`));
}

function formatTimestamp(timestamp: string) {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(new Date(timestamp));
}

function formatScheduledTime(time: string) {
  return new Intl.DateTimeFormat("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  }).format(new Date(`2000-01-01T${time}+05:30`));
}

function visitStatus(status: string | undefined) {
  const labels: Record<string, string> = {
    planned: "Planned",
    scheduled: "Scheduled",
    arrived: "Cook arrived",
    verified: "Customer verified",
    in_progress: "In progress",
    completed: "Completed",
    cancelled: "Cancelled",
    exception: "Needs admin attention",
  };
  return status ? (labels[status] ?? "Needs admin attention") : "Completed";
}

export function CompletedVisitHistory({
  visits,
  heading = "Completed visits",
  description = "Each visit is saved after the cook verifies the customer’s finish code.",
  showCustomer = false,
  emptyMessage = "Completed visits will appear here after the finish code is verified.",
  basePath,
  page = 1,
  totalPages = 1,
}: {
  visits: CompletedVisitHistoryItem[];
  heading?: string;
  description?: string;
  showCustomer?: boolean;
  emptyMessage?: string;
  basePath?: string;
  page?: number;
  totalPages?: number;
}) {
  return (
    <section className="mt-8">
      <div>
        <h2 className="font-serif text-2xl">{heading}</h2>
        <p className="text-muted-foreground mt-1 max-w-2xl text-sm leading-relaxed">
          {description}
        </p>
      </div>
      {visits.length === 0 ? (
        <p className="border-border bg-background text-muted-foreground mt-4 rounded-2xl border border-dashed p-5 leading-relaxed">
          {emptyMessage}
        </p>
      ) : (
        <ol className="mt-4 space-y-4">
          {visits.map((visit) => (
            <li key={visit.id}>
              <article className="border-border bg-background rounded-2xl border p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-primary inline-flex items-center gap-2 text-sm font-bold">
                      {visit.status && visit.status !== "completed" ? (
                        <Clock3 size={17} aria-hidden="true" />
                      ) : (
                        <CircleCheck size={17} aria-hidden="true" />
                      )}
                      {visitStatus(visit.status)}
                    </p>
                    <h3 className="mt-2 font-serif text-xl">
                      {formatServiceDate(visit.serviceDate)}
                    </h3>
                  </div>
                  {visit.bookingId && (
                    <p className="text-muted-foreground mt-3 break-all text-xs">
                      Booking {visit.bookingId}
                      {visit.occurrenceId
                        ? ` · Individual visit ${visit.occurrenceId}`
                        : " · Historical legacy visit"}
                    </p>
                  )}
                  {visit.ambiguousHistory && (
                    <p className="text-warning-foreground bg-sun-soft mt-3 rounded-xl p-3 text-sm">
                      Another historical record may overlap this visit. Admin review
                      is required; the records have not been linked.
                    </p>
                  )}
                  {visit.exceptionResolved && (
                    <p className="text-muted-foreground mt-3 text-sm">
                      An earlier exception was resolved.
                    </p>
                  )}
                  <span className="bg-sage-soft text-primary inline-flex min-h-10 items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold">
                    <ChefHat size={16} aria-hidden="true" />
                    {visit.cookName ?? "Cook details unavailable"}
                  </span>
                </div>
                {(showCustomer || visit.menuItems.length > 0) && (
                  <div className="text-muted-foreground mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">
                    {showCustomer && (
                      <p className="inline-flex items-center gap-2">
                        <Users size={15} aria-hidden="true" />
                        {visit.customerName ?? "Customer details unavailable"}
                      </p>
                    )}
                    {visit.menuItems.length > 0 && (
                      <p>
                        <span className="text-foreground font-semibold">
                          Menu:
                        </span>{" "}
                        {visit.menuItems.join(", ")}
                      </p>
                    )}
                  </div>
                )}
                <div className="text-muted-foreground mt-4 grid gap-2 text-sm sm:grid-cols-2">
                  {visit.scheduledStart && visit.scheduledEnd && (
                    <p className="sm:col-span-2">
                      Scheduled {formatScheduledTime(visit.scheduledStart)}–{formatScheduledTime(visit.scheduledEnd)}
                    </p>
                  )}
                  <p className="inline-flex items-start gap-2">
                    <CalendarDays
                      size={16}
                      aria-hidden="true"
                      className="mt-0.5"
                    />
                    {visit.startedAt
                      ? `Started ${formatTimestamp(visit.startedAt)}`
                      : "Not started"}
                  </p>
                  <p className="inline-flex items-start gap-2">
                    <Clock3 size={16} aria-hidden="true" className="mt-0.5" />
                    {visit.completedAt
                      ? `Finished ${formatTimestamp(visit.completedAt)}`
                      : "Not completed"}
                  </p>
                </div>
                {visit.quotedPrice !== undefined && (
                  <p className="text-muted-foreground mt-4 text-sm">
                    {visit.quotedPrice === null
                      ? "No confirmed service price was saved for this booking."
                      : `Confirmed service price: ${formatIndianRupees(visit.quotedPrice)}`}
                  </p>
                )}
              </article>
            </li>
          ))}
        </ol>
      )}
      {basePath && totalPages > 1 && (
        <nav
          aria-label="Completed visit pages"
          className="mt-5 flex flex-wrap items-center justify-between gap-3"
        >
          <p className="text-muted-foreground text-sm">
            Page {page} of {totalPages}
          </p>
          <div className="flex gap-2">
            {page > 1 && (
              <Link
                href={`${basePath}?page=${page - 1}`}
                className="border-border text-primary inline-flex min-h-11 items-center rounded-full border px-4 font-semibold"
              >
                Previous
              </Link>
            )}
            {page < totalPages && (
              <Link
                href={`${basePath}?page=${page + 1}`}
                className="border-border text-primary inline-flex min-h-11 items-center rounded-full border px-4 font-semibold"
              >
                Next
              </Link>
            )}
          </div>
        </nav>
      )}
    </section>
  );
}
