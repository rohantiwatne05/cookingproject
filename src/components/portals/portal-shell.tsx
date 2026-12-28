import Link from "next/link";
import type { ReactNode } from "react";
import {
  Banknote,
  CalendarDays,
  ChefHat,
  CircleUserRound,
  Clock3,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  MapPin,
  MessageSquareMore,
  Sparkles,
  UserRound,
  Users,
  Utensils,
  type LucideIcon,
} from "lucide-react";
import { signOutPortal } from "@/app/actions/customer-sign-out";
import { BrandMark } from "@/components/layout/brand-mark";

type PortalKind = "customer" | "cook" | "admin";
type PortalLink = { label: string; href: string; icon?: LucideIcon };

const portalLinks: Record<PortalKind, PortalLink[]> = {
  customer: [
    { label: "Dashboard", href: "/customer/dashboard", icon: LayoutDashboard },
    { label: "Menu", href: "/customer/menu", icon: Utensils },
    { label: "Profile", href: "/customer/profile", icon: UserRound },
    { label: "Addresses", href: "/customer/addresses", icon: MapPin },
    { label: "Bookings", href: "/customer/bookings", icon: CalendarDays },
  ],
  cook: [
    { label: "Dashboard", href: "/cook/dashboard", icon: LayoutDashboard },
    { label: "Schedule", href: "/cook/schedule", icon: CalendarDays },
    {
      label: "Completed visits",
      href: "/cook/completed-visits",
      icon: CalendarDays,
    },
    { label: "Earnings", href: "/cook/earnings", icon: Banknote },
    { label: "Profile", href: "/cook/profile", icon: UserRound },
    { label: "Skills", href: "/cook/skills", icon: Sparkles },
    { label: "Availability", href: "/cook/availability", icon: Clock3 },
    {
      label: "Booking support",
      href: "/cook/booking-requests",
      icon: MessageSquareMore,
    },
  ],
  admin: [
    { label: "Overview", href: "/admin", icon: LayoutDashboard },
    { label: "Customers", href: "/admin/customers", icon: UserRound },
    { label: "Cooks", href: "/admin/cooks", icon: ChefHat },
    { label: "Workforce", href: "/admin/workforce", icon: Users },
    { label: "Leave", href: "/admin/leave", icon: CalendarDays },
    {
      label: "Cook verification",
      href: "/admin/cook-verification",
      icon: CircleUserRound,
    },
    { label: "Bookings", href: "/admin/bookings", icon: CalendarDays },
    {
      label: "Completed visits",
      href: "/admin/completed-visits",
      icon: CalendarDays,
    },
    { label: "Subscriptions", href: "/admin/subscriptions", icon: Clock3 },
    { label: "Pricing", href: "/admin/pricing", icon: IndianRupee },
    { label: "Payments", href: "/admin/payments", icon: Banknote },
    { label: "Service areas", href: "/admin/service-areas", icon: MapPin },
    {
      label: "Support requests",
      href: "/admin/support-requests",
      icon: MessageSquareMore,
    },
  ],
};

const customerDescriptions: Record<string, string> = {
  dashboard:
    "A quick view of your next visit, saved address, and the actions that matter most.",
  menu: "Choose dishes by meal and dietary preference, then add them to a one-time or recurring cooking request.",
  profile:
    "Keep the account details cooks and booking support need up to date.",
  addresses:
    "Save the homes and workplaces where your cooks should prepare meals.",
  bookings:
    "Review upcoming visits, weekly subscriptions, and completed or cancelled bookings.",
};

const descriptions: Record<PortalKind, string> = {
  customer: "Your home cooking, all in one place.",
  cook: "Your cook application, schedule, and upcoming home visits.",
  admin: "Review cook applications and manage platform operations.",
};

const adminDescriptions: Record<string, string> = {
  overview:
    "A quick view of bookings, cook readiness, and work needing attention.",
  customers: "Browse customer accounts and their booking activity.",
  cooks: "Review approved cooks and the PIN codes they serve.",
  workforce: "Review cook availability, assignments and locality coverage.",
  leave: "Review cook leave requests and confirmed booking conflicts.",
  "cook-verification": "Review new cook applications before approving access.",
  bookings: "Find customer visits and review their current assignments.",
  "completed-visits":
    "Review service dates and the verified start and finish times for completed visits.",
  subscriptions: "Review weekly and monthly recurring booking series.",
  pricing: "Set the customer-facing launch base prices for cooking visits.",
  payments: "Manage cook payout settings and offline settlement records.",
  "service-areas": "Check PIN-code coverage and booking readiness.",
  "support-requests": "Review cook support requests and share an update.",
};

export function PortalShell({
  kind,
  section,
  children,
}: {
  kind: PortalKind;
  section: string;
  children?: ReactNode;
}) {
  const title = section
    .replaceAll("-", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
  const links =
    kind === "cook" && section === "application-status"
      ? []
      : portalLinks[kind];
  const description =
    kind === "admin"
      ? (adminDescriptions[section] ?? descriptions.admin)
      : kind === "customer"
        ? (customerDescriptions[section] ?? descriptions.customer)
        : section === "schedule"
          ? "Your confirmed visits, customer menus, service addresses, and live visit timers."
          : section === "completed-visits"
            ? "Review visits saved after customers verify cooking has finished."
            : "Prepare for your next visit and keep your confirmed cooking schedule in one place.";

  return (
    <main className="bg-background portal-wash min-h-screen">
      <header className="border-border/70 bg-card/90 sticky top-0 z-40 border-b shadow-[0_8px_28px_rgba(46,40,42,0.04)] backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
          <Link
            href={
              kind === "customer"
                ? "/customer/dashboard"
                : kind === "admin"
                  ? "/admin"
                  : "/"
            }
            className="flex items-center gap-2.5 text-xl font-extrabold tracking-[-0.06em]"
          >
            <BrandMark />
          </Link>
          <div className="flex items-center gap-2">
            <span className="border-saffron/20 bg-sun-soft/60 text-foreground inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-[11px] font-extrabold tracking-[0.12em] uppercase">
              <span
                className="bg-saffron size-1.5 rounded-full"
                aria-hidden="true"
              />
              {kind === "customer"
                ? "Your kitchen"
                : kind === "cook"
                  ? "Cook portal"
                  : "Admin"}
            </span>
            <form action={signOutPortal.bind(null, kind)} className="lg:hidden">
              <button
                type="submit"
                aria-label="Sign out"
                className="text-muted-foreground hover:bg-muted grid size-11 place-items-center rounded-full"
              >
                <LogOut size={18} aria-hidden="true" />
              </button>
            </form>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl gap-5 px-4 py-5 sm:px-6 sm:py-8 lg:grid-cols-[244px_minmax(0,1fr)] lg:gap-8 lg:px-8 lg:py-10">
        <aside className="lg:border-border/80 lg:bg-card/80 min-w-0 lg:sticky lg:top-24 lg:h-fit lg:rounded-[1.75rem] lg:border lg:p-4 lg:shadow-[0_16px_50px_rgba(46,40,42,0.055)]">
          <div className="lg:border-border/70 mb-4 hidden items-center gap-3 px-2 pb-4 lg:flex lg:border-b">
            <span className="bg-primary text-primary-foreground grid size-10 place-items-center rounded-full">
              <CircleUserRound aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-bold">
                {kind === "admin"
                  ? "Admin"
                  : kind === "cook"
                    ? "Cook portal"
                    : "Customer portal"}
              </p>
              <p className="text-muted-foreground text-xs">
                {kind === "customer" ? "Your workspace" : "Protected workspace"}
              </p>
            </div>
          </div>

          {links.length > 0 && (
            <nav
              aria-label={`${kind} portal navigation`}
              className={
                kind === "admin"
                  ? "grid grid-cols-2 gap-2 lg:grid-cols-1"
                  : "-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0 lg:pb-0"
              }
            >
              {links.map((link) => {
                const Icon = link.icon ?? LayoutDashboard;
                const isCurrent =
                  kind === "admin" && section === "overview"
                    ? link.href === "/admin"
                    : link.href.endsWith(`/${section}`);
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    aria-current={isCurrent ? "page" : undefined}
                    className={`flex min-h-11 items-center gap-2 rounded-full border px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                      kind === "admin" ? "w-full min-w-0" : "shrink-0"
                    } lg:rounded-xl ${
                      isCurrent
                        ? "border-primary bg-primary text-primary-foreground ring-primary/10 shadow-sm ring-1"
                        : "border-border bg-card text-muted-foreground hover:border-primary/20 hover:bg-muted/70 hover:text-foreground lg:border-transparent"
                    }`}
                  >
                    <Icon size={16} aria-hidden="true" /> {link.label}
                  </Link>
                );
              })}
            </nav>
          )}

          <form
            action={signOutPortal.bind(null, kind)}
            className="border-border mt-4 hidden border-t pt-4 lg:block"
          >
            <button
              type="submit"
              className="text-muted-foreground hover:bg-muted hover:text-foreground flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold transition-colors"
            >
              <LogOut size={16} aria-hidden="true" />
              Sign out
            </button>
          </form>
        </aside>

        <section
          className="rg-surface min-w-0 p-5 sm:p-8 lg:min-h-[560px] lg:p-10"
          aria-labelledby="portal-title"
        >
          <div className="flex items-center gap-2.5">
            <span
              className="bg-saffron size-2 rounded-full shadow-[0_0_0_4px_color-mix(in_srgb,var(--saffron)_16%,transparent)]"
              aria-hidden="true"
            />
            <p className="text-accent text-[11px] font-extrabold tracking-[0.2em] uppercase">
              {kind} workspace
            </p>
          </div>
          <h1
            id="portal-title"
            className="mt-3 font-serif text-4xl tracking-[-0.045em] sm:text-5xl"
          >
            {title}
          </h1>
          <p className="text-muted-foreground mt-3 max-w-2xl leading-relaxed">
            {description}
          </p>
          {children ?? (
            <div className="border-border bg-background mt-8 rounded-2xl border border-dashed p-6">
              <p className="font-semibold">
                {kind === "admin"
                  ? `${title} is not available yet.`
                  : `Manage ${title.toLowerCase()} from this workspace.`}
              </p>
              <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
                {kind === "admin"
                  ? "Choose another section from the admin navigation."
                  : "Use the portal navigation to view your available information."}
              </p>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
