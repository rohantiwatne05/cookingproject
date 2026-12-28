import Link from "next/link";
import { ArrowRight, CalendarDays, ChefHat, Clock3 } from "lucide-react";
import { PortalShell } from "@/components/portals/portal-shell";
import { CookSchedule } from "@/components/portals/cook-schedule";
import { listCookSchedule } from "@/lib/database/cook-bookings";
import { requireCookSession } from "@/lib/supabase/cook-session";
import { getNextCookVisit } from "@/lib/cook-schedule";
import { listPortalOccurrenceVisits } from "@/lib/database/portal-occurrence-visits";

export default async function CookDashboardPage() {
  const { supabase, userId, application } = await requireCookSession();
  const [scheduleResult, visitsResult] = await Promise.all([
    listCookSchedule(supabase, userId),
    listPortalOccurrenceVisits(supabase),
  ]);

  if (scheduleResult.error) {
    throw new Error("Unable to load your cook schedule.", {
      cause: scheduleResult.error,
    });
  }
  if (visitsResult.error)
    throw new Error("Unable to load visit progress.", {
      cause: visitsResult.error,
    });

  const bookings = scheduleResult.data ?? [];
  const now = new Date();
  const upcoming = bookings
    .map((booking) => ({ booking, visit: getNextCookVisit(booking, now) }))
    .filter((entry) => entry.visit !== null)
    .sort((left, right) => left.visit!.startAt - right.visit!.startAt);

  return (
    <PortalShell kind="cook" section="dashboard">
      <div className="text-primary-foreground relative mt-8 overflow-hidden rounded-[2rem] bg-[linear-gradient(135deg,var(--primary-deep)_0%,var(--primary)_62%,var(--primary-light)_100%)] p-7 shadow-[0_24px_70px_rgba(87,58,82,0.18)] sm:p-9">
        <span
          className="absolute -top-16 -right-16 size-56 rounded-full border border-white/15 bg-white/[0.06]"
          aria-hidden="true"
        />
        <div className="relative flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-on-primary-subtle text-xs font-bold tracking-[0.18em] uppercase">
              Welcome back, chef
            </p>
            <h2 className="mt-3 font-serif text-4xl leading-tight sm:text-5xl">
              {application.full_name}
            </h2>
            <p className="text-on-primary-soft mt-3 max-w-xl leading-relaxed">
              Your confirmed menu, address, and timing are ready before every
              visit.
            </p>
          </div>
          <Link
            href="/cook/schedule"
            className="bg-accent text-accent-foreground hover:bg-accent/90 inline-flex min-h-14 shrink-0 items-center justify-center gap-2 rounded-full px-7 py-4 font-extrabold shadow-[0_14px_34px_rgba(87,58,82,0.28)] transition-transform hover:-translate-y-0.5"
          >
            Open schedule <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </div>
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        <Link
          href="/cook/schedule"
          className="rg-card hover:border-primary p-6 transition-all hover:-translate-y-0.5"
        >
          <span className="text-primary bg-sage-soft grid size-10 place-items-center rounded-full">
            <CalendarDays size={19} aria-hidden="true" />
          </span>
          <p className="mt-5 font-serif text-3xl">{upcoming.length}</p>
          <p className="text-muted-foreground mt-1 text-sm">Upcoming visits</p>
        </Link>
        <div className="rg-card p-6">
          <span className="bg-sun-soft text-warning-foreground grid size-10 place-items-center rounded-full">
            <ChefHat size={19} aria-hidden="true" />
          </span>
          <p className="mt-5 font-serif text-3xl">{bookings.length}</p>
          <p className="text-muted-foreground mt-1 text-sm">Schedule entries</p>
        </div>
        <div className="rg-card p-6">
          <span className="bg-clay-soft text-accent grid size-10 place-items-center rounded-full">
            <Clock3 size={19} aria-hidden="true" />
          </span>
          <p className="mt-5 font-serif text-xl">
            {upcoming[0]
              ? new Intl.DateTimeFormat("en-IN", {
                  hour: "numeric",
                  minute: "2-digit",
                  timeZone: "Asia/Kolkata",
                }).format(upcoming[0].visit!.startAt)
              : "No visit"}
          </p>
          <p className="text-muted-foreground mt-1 text-sm">Next start time</p>
        </div>
      </div>

      <section className="mt-10" aria-labelledby="upcoming-visits-title">
        <div className="flex items-center justify-between gap-4">
          <h2 id="upcoming-visits-title" className="font-serif text-2xl">
            Upcoming visits
          </h2>
          <Link
            href="/cook/schedule"
            className="text-primary text-sm font-bold underline underline-offset-4"
          >
            Full schedule
          </Link>
        </div>
        <CookSchedule
          bookings={scheduleResult.data ?? []}
          occurrenceVisits={visitsResult.data ?? []}
          limit={3}
        />
      </section>
    </PortalShell>
  );
}
