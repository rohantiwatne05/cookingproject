import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  Clock3,
  CookingPot,
  MapPin,
  Soup,
  Sparkles,
  UsersRound,
} from "lucide-react";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";

const serviceOptions = [
  {
    title: "Everyday cooking",
    detail: "Fresh meals, made in your kitchen.",
    label: "For every day",
    icon: CookingPot,
  },
  {
    title: "Meal prep",
    detail: "A little planning for a calmer week.",
    label: "For the week",
    icon: Soup,
  },
  {
    title: "Special occasions",
    detail: "A helping hand when the table gets full.",
    label: "For gathering",
    icon: Sparkles,
  },
];

const bookingSteps = [
  {
    title: "Share your routine",
    detail: "Tell us what you would like cooked and when you need help.",
    icon: UsersRound,
  },
  {
    title: "Choose a cook and time",
    detail: "Find a cook and schedule that fit your household.",
    icon: Clock3,
  },
  {
    title: "Enjoy cooking at home",
    detail: "Your cook prepares meals in your own kitchen.",
    icon: CookingPot,
  },
];

export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <main>
        <section
          aria-labelledby="home-hero-heading"
          className="bg-primary-deep relative isolate min-h-[42rem] overflow-hidden sm:min-h-[46rem] lg:min-h-[42rem]"
        >
          <Image
            src="https://images.unsplash.com/photo-1556911220-e15b29be8c8f?auto=format&fit=crop&w=1800&q=85"
            alt="A woman cooking in a bright home kitchen"
            fill
            priority
            unoptimized
            sizes="100vw"
            className="object-cover object-[62%_center]"
          />
          <div
            className="from-primary-deep/95 via-primary-deep/75 to-primary-deep/15 absolute inset-0 bg-gradient-to-r"
            aria-hidden="true"
          />
          <div
            className="from-primary-deep/65 to-primary-deep/10 absolute inset-0 bg-gradient-to-t via-transparent"
            aria-hidden="true"
          />
          <div className="relative z-10 mx-auto flex min-h-[42rem] max-w-[1320px] items-center px-5 py-16 sm:min-h-[46rem] sm:px-8 lg:min-h-[42rem] lg:py-20">
            <div className="max-w-3xl">
              <div className="text-primary-foreground mb-7 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-sm font-semibold backdrop-blur">
                <MapPin size={16} aria-hidden="true" />
                Home cooking, starting in Pune
              </div>
              <p className="text-saffron mb-4 text-xs font-extrabold tracking-[0.22em] uppercase">
                Your home cooking, your way.
              </p>
              <h1
                id="home-hero-heading"
                className="text-primary-foreground max-w-3xl font-serif text-5xl leading-[1.02] tracking-[-0.045em] text-balance sm:text-6xl lg:text-7xl"
              >
                A home cook for the way you live.
              </h1>
              <p className="text-on-primary-soft mt-6 max-w-2xl text-base leading-relaxed text-pretty sm:mt-7 sm:text-lg sm:leading-[1.75]">
                Find a professional cook for your home. Choose what gets
                prepared, bring your groceries, and set a routine that works for
                your household.
              </p>
              <div className="mt-8 flex w-full flex-col gap-3 sm:mt-9 sm:w-auto sm:flex-row sm:items-center">
                <Link
                  href="/register"
                  className="bg-background text-foreground hover:bg-sun-soft inline-flex min-h-14 items-center justify-center gap-2 rounded-full px-7 py-4 font-bold shadow-[0_12px_30px_rgba(20,12,22,0.22)] transition-all hover:-translate-y-0.5 hover:shadow-lg"
                >
                  Find a cook <ArrowRight size={18} aria-hidden="true" />
                </Link>
                <Link
                  href="/how-it-works"
                  className="text-primary-foreground hover:text-saffron inline-flex min-h-14 items-center justify-center gap-2 rounded-full px-5 py-4 font-bold transition-colors"
                >
                  See how it works <ArrowRight size={17} aria-hidden="true" />
                </Link>
              </div>
              <ul
                aria-label="RasoiGo service highlights"
                className="text-on-primary-soft mt-9 flex flex-wrap gap-x-6 gap-y-3 border-t border-white/20 pt-5 text-sm font-medium sm:mt-10"
              >
                <li className="inline-flex items-center gap-2">
                  <Check
                    className="text-saffron shrink-0"
                    size={16}
                    aria-hidden="true"
                  />
                  Your ingredients
                </li>
                <li className="inline-flex items-center gap-2">
                  <Check
                    className="text-saffron shrink-0"
                    size={16}
                    aria-hidden="true"
                  />
                  Your kitchen
                </li>
                <li className="inline-flex items-center gap-2">
                  <Check
                    className="text-saffron shrink-0"
                    size={16}
                    aria-hidden="true"
                  />
                  Your schedule
                </li>
              </ul>
            </div>
          </div>
        </section>

        <section
          className="mx-auto max-w-[1320px] px-5 py-16 md:px-8 md:py-24"
          aria-labelledby="services-heading"
        >
          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div>
              <p className="text-accent text-xs font-bold tracking-[0.18em] uppercase">
                A little help, your way
              </p>
              <h2
                id="services-heading"
                className="mt-3 max-w-2xl font-serif text-4xl leading-tight text-balance md:text-5xl"
              >
                Cooking help for the moments that matter.
              </h2>
            </div>
            <Link
              href="/services"
              className="text-primary inline-flex min-h-11 items-center gap-2 text-sm font-bold hover:underline"
            >
              Explore services <ArrowRight size={17} aria-hidden="true" />
            </Link>
          </div>
          <div className="mt-9 grid gap-4 md:mt-12 md:grid-cols-3 md:gap-5">
            {serviceOptions.map(
              ({ title, detail, label, icon: Icon }, index) => (
                <article
                  key={title}
                  className={`group flex min-h-64 flex-col rounded-[1.75rem] border p-6 transition-[transform,box-shadow] duration-200 hover:-translate-y-1 hover:shadow-[0_18px_44px_rgba(46,40,42,0.12)] sm:p-8 ${
                    index === 0
                      ? "border-primary-deep bg-primary-deep text-primary-foreground shadow-[0_20px_55px_rgba(62,42,61,0.16)]"
                      : "border-border/80 bg-card text-foreground shadow-[0_10px_30px_rgba(46,40,42,0.055)]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-4">
                    <span
                      className={`text-xs font-bold tracking-[0.16em] uppercase ${
                        index === 0 ? "text-saffron" : "text-accent"
                      }`}
                    >
                      0{index + 1} / {label}
                    </span>
                    <span
                      className={`grid size-12 place-items-center rounded-2xl ${
                        index === 0
                          ? "text-primary-foreground bg-white/10"
                          : index === 1
                            ? "bg-sage-soft text-primary"
                            : "bg-sun-soft text-accent"
                      }`}
                    >
                      <Icon size={22} aria-hidden="true" />
                    </span>
                  </div>
                  <div className="mt-auto pt-10">
                    <h3 className="font-serif text-2xl sm:text-3xl">{title}</h3>
                    <p
                      className={`mt-2 max-w-sm leading-relaxed ${
                        index === 0
                          ? "text-on-primary-soft"
                          : "text-muted-foreground"
                      }`}
                    >
                      {detail}
                    </p>
                    <Link
                      href="/services"
                      className={`mt-5 inline-flex min-h-11 items-center gap-2 text-sm font-bold transition-colors ${
                        index === 0
                          ? "text-primary-foreground hover:text-saffron"
                          : "text-primary hover:text-accent"
                      }`}
                    >
                      Explore this service
                      <ArrowRight
                        size={16}
                        className="transition-transform duration-200 group-hover:translate-x-1"
                        aria-hidden="true"
                      />
                    </Link>
                  </div>
                </article>
              ),
            )}
          </div>
        </section>

        <section
          className="border-border/80 bg-card/75 border-y"
          aria-labelledby="booking-steps-heading"
        >
          <div className="mx-auto max-w-[1320px] px-5 py-16 md:px-8 md:py-24">
            <div className="max-w-2xl">
              <p className="text-accent text-xs font-bold tracking-[0.18em] uppercase">
                Simple steps
              </p>
              <h2
                id="booking-steps-heading"
                className="mt-3 font-serif text-4xl leading-tight text-balance md:text-5xl"
              >
                From your routine to a home-cooked meal.
              </h2>
              <p className="text-muted-foreground mt-4 text-base leading-relaxed">
                Choose the kind of help you need, find a cook who fits, and
                arrange a time that works for your home.
              </p>
            </div>
            <ol className="mt-9 grid gap-4 md:mt-12 md:grid-cols-3 md:gap-5">
              {bookingSteps.map(({ title, detail, icon: Icon }, index) => (
                <li
                  key={title}
                  className="border-border bg-background flex min-h-56 flex-col rounded-[1.5rem] border p-6 sm:p-7"
                >
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-accent text-xs font-extrabold tracking-[0.18em] uppercase">
                      Step 0{index + 1}
                    </span>
                    <span className="bg-sage-soft text-primary grid size-11 place-items-center rounded-2xl">
                      <Icon size={20} aria-hidden="true" />
                    </span>
                  </div>
                  <h3 className="mt-7 font-serif text-2xl">{title}</h3>
                  <p className="text-muted-foreground mt-2 leading-relaxed">
                    {detail}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-5 py-16 md:px-8 md:py-24">
          <div className="border-border/80 bg-sage-soft/80 text-foreground relative isolate flex flex-col justify-between gap-8 overflow-hidden rounded-[2.5rem] border p-7 shadow-[0_24px_70px_rgba(46,40,42,0.08)] sm:p-10 lg:flex-row lg:items-center lg:p-14">
            <span
              className="border-primary/10 pointer-events-none absolute -top-32 right-[12%] z-0 size-80 rounded-full border"
              aria-hidden="true"
            />
            <span
              className="border-primary/10 pointer-events-none absolute -top-20 right-[18%] z-0 size-56 rounded-full border"
              aria-hidden="true"
            />
            <div className="relative z-10 max-w-2xl">
              <p className="text-accent text-xs font-bold tracking-[0.18em] uppercase">
                For cooks who care about their craft
              </p>
              <h2 className="mt-3 font-serif text-4xl leading-tight sm:text-5xl">
                Bring your love of cooking into someone&apos;s home.
              </h2>
              <p className="text-muted-foreground mt-4 max-w-xl leading-relaxed">
                Meet households looking for a skilled cook. Start by telling us
                a little about yourself.
              </p>
            </div>
            <Link
              href="/become-a-cook"
              className="bg-primary text-on-primary hover:bg-primary-deep relative z-10 inline-flex min-h-14 shrink-0 items-center justify-center gap-2 rounded-full px-6 py-4 font-bold shadow-sm transition-all hover:-translate-y-0.5"
            >
              Cook with RasoiGo <ArrowRight size={17} aria-hidden="true" />
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
