import Image from "next/image";
import Link from "next/link";
import {
  ArrowDownRight,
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
import { HeroSplitText } from "@/components/marketing/hero-split-text";

const serviceOptions = [
  {
    title: "Everyday cooking",
    detail: "Fresh meals, made in your kitchen.",
    icon: CookingPot,
  },
  {
    title: "Meal prep",
    detail: "A little planning for a calmer week.",
    icon: Soup,
  },
  {
    title: "Special occasions",
    detail: "A helping hand when the table gets full.",
    icon: Sparkles,
  },
];

export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <main>
        <section className="bg-primary-deep relative isolate mx-auto mt-7 grid max-w-[1320px] gap-9 overflow-hidden rounded-[2rem] px-5 py-8 shadow-[0_32px_90px_rgba(46,40,42,0.18)] sm:rounded-[2.5rem] sm:px-8 sm:py-10 lg:grid-cols-[0.95fr_1.05fr] lg:items-center lg:gap-12 lg:rounded-[3rem] lg:px-12 lg:py-12">
          <div
            className="hero-ambient pointer-events-none absolute inset-0 z-0"
            aria-hidden="true"
          >
            <span className="hero-ambient__glow hero-ambient__glow--fig" />
            <span className="hero-ambient__glow hero-ambient__glow--saffron" />
          </div>
          <div className="relative z-10 flex flex-col items-start">
            <div className="text-primary-foreground mb-7 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-sm font-semibold backdrop-blur">
              <MapPin size={16} aria-hidden="true" /> Thoughtfully starting in
              Pune
            </div>
            <p className="text-saffron mb-4 text-xs font-extrabold tracking-[0.22em] uppercase">
              Your home. Your kitchen. Your cook.
            </p>
            <h1
              aria-label="Good food feels closer to home."
              className="text-primary-foreground max-w-2xl font-serif text-5xl leading-[1.01] tracking-[-0.045em] text-balance sm:text-6xl lg:text-7xl"
            >
              Good food feels{" "}
              <HeroSplitText text="closer" className="text-saffron italic" /> to
              home.
            </h1>
            <p className="text-on-primary-soft mt-7 max-w-lg text-lg leading-[1.75] text-pretty">
              Find a professional cook for your own kitchen. You bring the
              ingredients; they bring the skill, care, and a little more room in
              your day.
            </p>
            <div className="mt-9 flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-center">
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
                See how it works <ArrowDownRight size={17} aria-hidden="true" />
              </Link>
            </div>
            <div className="text-on-primary-soft mt-10 flex items-center gap-3 border-t border-white/15 pt-5 text-sm">
              <span className="text-saffron grid size-9 shrink-0 place-items-center rounded-full bg-white/10">
                <Check size={17} aria-hidden="true" />
              </span>
              <span>
                <span className="text-primary-foreground block font-bold">
                  Groceries stay yours.
                </span>
                The cooking happens at home.
              </span>
            </div>
          </div>

          <div className="relative z-10 rounded-[2rem] border border-white/15 bg-white/5 p-2 shadow-[0_28px_80px_rgba(20,12,22,0.28)] sm:rounded-[2.35rem] sm:p-2.5">
            <div className="bg-primary-light/20 relative min-h-[390px] overflow-hidden rounded-[1.55rem] sm:min-h-[540px] sm:rounded-[1.9rem]">
              <Image
                src="https://images.unsplash.com/photo-1556911220-e15b29be8c8f?auto=format&fit=crop&w=1400&q=85"
                alt="A bright, welcoming home kitchen ready for cooking"
                fill
                priority
                unoptimized
                sizes="(max-width: 1024px) 100vw, 48vw"
                className="object-cover"
              />
              <div className="from-primary-deep/75 via-primary/10 absolute inset-0 bg-gradient-to-t to-transparent" />
              <div className="border-background/70 bg-background/95 text-foreground absolute top-4 left-4 inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-bold tracking-wide shadow-sm backdrop-blur sm:top-7 sm:left-7">
                <span
                  className="bg-accent size-1.5 rounded-full"
                  aria-hidden="true"
                />
                IN YOUR KITCHEN · PUNE
              </div>
              <div className="bg-background/95 border-background/60 absolute inset-x-3 bottom-3 rounded-2xl border p-4 shadow-[0_16px_40px_rgba(20,12,22,0.2)] backdrop-blur-md sm:inset-x-7 sm:bottom-7 sm:p-6">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-accent text-xs font-extrabold tracking-[0.16em] uppercase">
                      A better kind of help
                    </p>
                    <p className="mt-2 max-w-sm font-serif text-2xl leading-snug sm:text-3xl">
                      Your kitchen, your ingredients, a cook who feels right.
                    </p>
                  </div>
                  <span className="bg-primary text-on-primary grid size-11 shrink-0 place-items-center rounded-full shadow-sm">
                    <CookingPot size={20} aria-hidden="true" />
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section
          className="border-border/80 bg-card/75 border-y backdrop-blur-sm"
          aria-labelledby="difference-heading"
        >
          <div className="mx-auto grid max-w-7xl gap-8 px-5 py-12 md:grid-cols-3 md:gap-12 md:px-8 md:py-16">
            <div className="md:col-span-1">
              <p className="text-accent text-xs font-bold tracking-[0.18em] uppercase">
                A simple difference
              </p>
              <h2
                id="difference-heading"
                aria-label="Not delivery. Home cooking."
                className="mt-2 font-serif text-3xl leading-tight"
              >
                Not delivery.{" "}
                <span className="text-primary italic">Home cooking.</span>
              </h2>
            </div>
            <p className="text-muted-foreground text-base leading-relaxed">
              Your cook comes to you and prepares food in your own kitchen. You
              choose the ingredients and the routine that works for your
              household.
            </p>
            <div className="flex items-start gap-3 text-sm leading-relaxed font-semibold">
              <span className="bg-muted text-primary grid size-9 shrink-0 place-items-center rounded-full">
                <Check size={17} aria-hidden="true" />
              </span>
              No food delivery, restaurant meals, or grocery markups. Just a
              cook in your home.
            </div>
          </div>
        </section>

        <section
          className="mx-auto max-w-7xl px-5 py-16 md:px-8 md:py-24"
          aria-labelledby="services-heading"
        >
          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div>
              <p className="text-accent text-xs font-bold tracking-[0.18em] uppercase">
                A little help, your way
              </p>
              <h2
                id="services-heading"
                className="mt-3 max-w-xl font-serif text-4xl leading-tight text-balance md:text-5xl"
              >
                Make space for the parts of home you love.
              </h2>
            </div>
            <Link
              href="/services"
              className="text-primary inline-flex items-center gap-2 text-sm font-bold hover:underline"
            >
              Explore services <ArrowRight size={17} aria-hidden="true" />
            </Link>
          </div>
          <div className="mt-10 grid gap-4 md:grid-cols-2 md:gap-5 lg:mt-12 lg:auto-rows-[12rem] lg:grid-cols-12">
            {serviceOptions.map(({ title, detail, icon: Icon }, index) => (
              <article
                key={title}
                className={`group relative isolate flex flex-col overflow-hidden rounded-[1.5rem] border transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:shadow-[0_18px_44px_rgba(46,40,42,0.1)] ${
                  index === 0
                    ? "bg-primary-deep text-primary-foreground border-primary-deep min-h-80 p-6 shadow-[0_20px_55px_rgba(62,42,61,0.18)] sm:p-8 md:col-span-2 md:min-h-[17rem] md:p-9 lg:col-span-7 lg:row-span-2 lg:min-h-0"
                    : "bg-card border-border/80 min-h-60 p-5 sm:p-6 md:min-h-[17rem] lg:col-span-5 lg:min-h-60"
                }`}
              >
                {index === 0 && (
                  <CookingPot
                    className="text-primary-foreground/10 pointer-events-none absolute top-1/2 -right-5 -z-10 hidden size-56 -translate-y-1/2 transition-transform duration-300 group-hover:translate-x-1 group-hover:scale-[1.03] md:right-2 md:block md:size-64"
                    strokeWidth={0.8}
                    aria-hidden="true"
                  />
                )}
                <div className="flex items-center justify-between">
                  <span
                    className={`text-xs font-bold tracking-[0.16em] uppercase ${
                      index === 0 ? "text-saffron" : "text-accent"
                    }`}
                  >
                    0{index + 1} /{" "}
                    {index === 0
                      ? "Everyday"
                      : index === 1
                        ? "For the week"
                        : "For gathering"}
                  </span>
                  <span
                    className={`grid size-12 place-items-center rounded-2xl ${
                      index === 0
                        ? "bg-background/10 text-primary-foreground"
                        : index === 1
                          ? "bg-sage-soft text-primary"
                          : "bg-sun-soft text-accent"
                    }`}
                  >
                    <Icon size={22} aria-hidden="true" />
                  </span>
                </div>
                <div
                  className={
                    index === 0
                      ? "relative z-10 mt-auto max-w-[22rem] pt-8"
                      : "mt-4"
                  }
                >
                  <h3
                    className={`font-serif text-2xl sm:text-3xl ${
                      index === 0 ? "md:text-4xl" : ""
                    }`}
                  >
                    {title}
                  </h3>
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
                    href="/register"
                    className={`group/link inline-flex min-h-11 items-center gap-2 text-sm font-bold transition-colors ${
                      index === 0
                        ? "text-primary-foreground hover:text-saffron mt-5"
                        : "text-primary mt-2"
                    }`}
                  >
                    Learn more
                    <ArrowRight
                      size={16}
                      className="transition-transform duration-200 group-hover/link:translate-x-1"
                      aria-hidden="true"
                    />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-5 pb-16 md:px-8 md:pb-24">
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

        <section className="border-border bg-card/55 border-t">
          <div className="text-muted-foreground mx-auto flex max-w-7xl flex-col gap-4 px-5 py-8 text-sm sm:flex-row sm:items-center sm:justify-between md:px-8">
            <span className="inline-flex items-center gap-2">
              <Clock3 size={16} aria-hidden="true" /> Set a routine that works
              for you
            </span>
            <span className="inline-flex items-center gap-2">
              <UsersRound size={16} aria-hidden="true" /> Managed and
              independent cook options
            </span>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
