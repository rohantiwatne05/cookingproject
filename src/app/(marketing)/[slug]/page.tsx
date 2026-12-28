import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Check, MapPin } from "lucide-react";
import { CustomerLoginForm } from "@/components/auth/customer-login-form";
import { CustomerRegistrationForm } from "@/components/auth/customer-registration-form";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { connection } from "next/server";
import {
  formatIndianRupees,
  getServicePricingCatalog,
  type ServicePricingPlan,
} from "@/lib/pricing";
import { getServiceBasePrices } from "@/lib/service-pricing-settings";
import { validateEnvironment } from "@/lib/validation/environment";

const pages = {
  "how-it-works": {
    title: "A good cook. In your own kitchen.",
    eyebrow: "How it works",
    description:
      "You choose what you want cooked and when. Your cook comes to your home, prepares meals with your groceries, and leaves your kitchen ready for the next day.",
    points: [
      "Tell us about your household and routine",
      "Choose a cook and a schedule that suits you",
      "Keep groceries and ingredients in your hands",
      "Your cook prepares food at home",
    ],
  },
  services: {
    title: "Cooking help that fits real life.",
    eyebrow: "Our services",
    description:
      "From everyday meals to planned meal prep, get cooking support in the place it matters most: your own kitchen.",
    points: [
      "Everyday home cooking",
      "Meal preparation for the week",
      "Occasion and gathering support",
      "One-time or recurring arrangements",
    ],
  },
  pricing: {
    title: "Clear plans, shaped around your home.",
    eyebrow: "Pricing",
    description:
      "Straightforward launch prices for one-time, weekly, and monthly home-cooking support. You provide the groceries; your cook prepares the food at home.",
    points: [
      "No food-delivery or packaging charges",
      "You choose and provide the groceries",
      "Launch prices shown before booking",
      "Payments will be enabled in a later release",
    ],
  },
  about: {
    title: "A little more ease around the table.",
    eyebrow: "About RasoiGo",
    description:
      "RasoiGo is being built to help households connect with professional cooks who prepare meals at home, using the ingredients the household chooses.",
    points: [
      "Home cooking, not food delivery",
      "Designed for households and cooks",
      "Starting with Pune, Maharashtra",
      "Built with care for everyday routines",
    ],
  },
  contact: {
    title: "Let’s talk about your kitchen.",
    eyebrow: "Contact",
    description:
      "We’re shaping RasoiGo for Pune households and cooks. Reach out to share what would make home cooking work better for you.",
    points: [
      "Households exploring a cook",
      "Cooks interested in joining",
      "Questions about how it works",
      "Ideas for bringing RasoiGo to your area",
    ],
  },
  "become-a-cook": {
    title: "Bring your cooking skills to RasoiGo.",
    eyebrow: "For cooks",
    description:
      "Apply to join RasoiGo by sharing your experience, cuisines, service areas, and weekly availability. Your profile stays inactive until an administrator reviews it.",
    points: [
      "Submit your cooking experience and preferred cuisines",
      "Tell us which PIN codes and days you can serve",
      "Wait for an administrator to review your application",
      "After approval, sign in to see bookings and addresses",
    ],
  },
  login: {
    title: "Welcome back to RasoiGo.",
    eyebrow: "Login",
    description: "Sign in to your RasoiGo account.",
    points: [
      "Sign in to your account",
      "Use a one-time code",
      "Manage addresses and cooking bookings after signing in",
    ],
  },
  register: {
    title: "Let’s find what works for your home.",
    eyebrow: "Get started",
    description:
      "Create a RasoiGo account and verify your contact details.",
    points: [
      "Sign in securely with a one-time code",
      "Groceries stay in your hands",
      "RasoiGo is starting in Pune",
    ],
  },
} satisfies Record<
  string,
  { title: string; eyebrow: string; description: string; points: string[] }
>;

type MarketingSlug = keyof typeof pages;

export async function generateStaticParams() {
  return Object.keys(pages).map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const page = pages[slug as MarketingSlug];
  return page ? { title: page.eyebrow, description: page.description } : {};
}

export default async function MarketingPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const page = pages[slug as MarketingSlug];
  if (!page) notFound();

  if (slug === "register") {
    await connection();
    const emailOtpEnabled = validateEnvironment().EMAIL_OTP_ENABLED === "true";
    return (
      <>
        <SiteHeader />
        <main className="mx-auto min-h-[65vh] max-w-7xl px-5 py-12 md:px-8 md:py-20">
          <CustomerRegistrationForm emailOtpEnabled={emailOtpEnabled} />
        </main>
        <SiteFooter />
      </>
    );
  }

  if (slug === "login") {
    await connection();
    const environment = validateEnvironment();
    return (
      <>
        <SiteHeader />
        <main className="mx-auto min-h-[65vh] max-w-7xl px-5 py-12 md:px-8 md:py-20">
          <CustomerLoginForm
            emailOtpEnabled={environment.EMAIL_OTP_ENABLED === "true"}
            legacyPhoneOtpEnabled={
              environment.LEGACY_PHONE_OTP_ENABLED === "true"
            }
          />
        </main>
        <SiteFooter />
      </>
    );
  }

  let pricingPlans: ServicePricingPlan[] = [];
  if (slug === "pricing") {
    await connection();
    pricingPlans = Object.values(
      getServicePricingCatalog(await getServiceBasePrices()),
    );
  }

  return (
    <>
      <SiteHeader />
      <main className="mx-auto min-h-[65vh] max-w-[1320px] px-5 py-14 md:px-8 md:py-24">
        <div className="bg-primary-deep relative isolate grid gap-10 overflow-hidden rounded-[2rem] p-6 shadow-[0_32px_90px_rgba(46,40,42,0.16)] sm:rounded-[2.5rem] sm:p-9 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:gap-12 lg:rounded-[3rem] lg:p-12">
          <div
            className="hero-ambient pointer-events-none absolute inset-0 z-0"
            aria-hidden="true"
          >
            <span className="hero-ambient__glow hero-ambient__glow--fig" />
            <span className="hero-ambient__glow hero-ambient__glow--saffron" />
          </div>
          <div className="relative z-10">
            <p className="text-saffron inline-flex items-center gap-2 text-xs font-extrabold tracking-[0.2em] uppercase">
              <MapPin size={15} aria-hidden="true" /> {page.eyebrow} · Pune
            </p>
            <h1 className="text-primary-foreground mt-6 max-w-3xl font-serif text-5xl leading-[1.02] tracking-[-0.04em] text-balance sm:text-6xl lg:text-7xl">
              {page.title}
            </h1>
            <p className="text-on-primary-soft mt-7 max-w-2xl text-lg leading-[1.75]">
              {page.description}
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link
                href={
                  slug === "become-a-cook"
                    ? "/cook/register"
                    : slug === "contact"
                      ? "/menu"
                      : slug === "pricing"
                        ? "/register"
                        : "/contact"
                }
                className="bg-background text-foreground hover:bg-sun-soft inline-flex min-h-14 items-center gap-2 rounded-full px-7 py-4 font-bold shadow-[0_12px_30px_rgba(20,12,22,0.2)] transition-all hover:-translate-y-0.5"
              >
                {slug === "become-a-cook"
                  ? "Apply as a cook"
                  : slug === "contact"
                    ? "Browse the menu"
                    : slug === "pricing"
                      ? "Get started"
                      : "Talk to us"}{" "}
                <ArrowRight size={17} aria-hidden="true" />
              </Link>
              {slug === "become-a-cook" && (
                <Link
                  href="/cook/login"
                  className="text-primary-foreground inline-flex min-h-12 items-center gap-2 rounded-full border border-white/25 bg-white/5 px-6 py-4 font-bold transition-colors hover:bg-white/10"
                >
                  Cook sign in
                </Link>
              )}
            </div>
            {slug === "pricing" && (
              <p className="text-on-primary-subtle mt-4 text-sm">
                Prices shown are service launch offers. Groceries are not
                included and payments are not collected yet.
              </p>
            )}
            {slug === "become-a-cook" && (
              <p className="text-on-primary-subtle mt-4 text-sm">
                Applied already? Sign in to check approval and open your
                schedule.
              </p>
            )}
          </div>
          <div className="border-background/60 bg-background/95 relative z-10 overflow-hidden rounded-[1.75rem] border p-6 shadow-[0_20px_60px_rgba(20,12,22,0.18)] sm:rounded-[2rem] sm:p-9">
            <span
              className="bg-sun-soft/55 absolute -top-20 -right-20 size-48 rounded-full"
              aria-hidden="true"
            />
            <div className="relative">
              <p className="text-accent text-xs font-extrabold tracking-[0.18em] uppercase">
                Made for real routines
              </p>
              <p className="text-primary mt-3 font-serif text-2xl">
                {slug === "pricing"
                  ? "Every plan includes"
                  : "The RasoiGo difference"}
              </p>
            </div>
            <ul className="relative mt-7 flex flex-col gap-5">
              {page.points.map((point) => (
                <li
                  key={point}
                  className="flex items-start gap-3 leading-relaxed"
                >
                  <span className="bg-sage-soft text-primary mt-0.5 grid size-7 shrink-0 place-items-center rounded-full">
                    <Check size={14} aria-hidden="true" />
                  </span>
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
        {slug === "pricing" && (
          <section aria-labelledby="launch-pricing-heading" className="mt-16">
            <div className="max-w-2xl">
              <p className="text-accent text-xs font-bold tracking-[0.18em] uppercase">
                Launch offers
              </p>
              <h2
                id="launch-pricing-heading"
                className="mt-3 font-serif text-4xl"
              >
                Simple pricing for the way you cook.
              </h2>
            </div>
            <ul className="mt-8 grid gap-4 lg:grid-cols-3">
              {pricingPlans.map((plan, index) => (
                <li key={plan.name}>
                  <article
                    className={`h-full rounded-3xl border p-6 shadow-[0_12px_36px_rgba(46,40,42,0.055)] transition-transform hover:-translate-y-0.5 sm:p-7 ${
                      index === 2
                        ? "border-primary/40 bg-sage-soft/40 ring-primary/10 ring-1"
                        : "border-border bg-card/90"
                    }`}
                  >
                    <p className="text-accent text-sm font-bold">{plan.name}</p>
                    <p className="text-muted-foreground mt-3 min-h-12 text-sm leading-relaxed">
                      {plan.description}
                    </p>
                    <p className="mt-6">
                      <span className="text-muted-foreground text-lg line-through">
                        {formatIndianRupees(plan.originalPrice)}
                      </span>
                      <span className="text-foreground ml-3 font-serif text-5xl tracking-tight">
                        {formatIndianRupees(plan.launchPrice)}
                      </span>
                    </p>
                    <p className="text-primary mt-2 text-sm font-semibold">
                      Launch price · groceries excluded
                    </p>
                    <Link
                      href="/register"
                      className={`mt-7 inline-flex min-h-11 items-center justify-center rounded-full px-5 font-bold ${
                        index === 2
                          ? "bg-primary text-on-primary shadow-sm"
                          : "border-border text-primary hover:border-primary"
                      }`}
                    >
                      Get started
                    </Link>
                  </article>
                </li>
              ))}
            </ul>
            <p className="text-muted-foreground mt-5 text-sm leading-relaxed">
              Monthly plans will be offered from the customer portal when
              monthly scheduling is enabled. Current payments are unavailable.
            </p>
          </section>
        )}
      </main>
      <SiteFooter />
    </>
  );
}
