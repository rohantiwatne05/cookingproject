import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowDown, ArrowRight, MapPin } from "lucide-react";
import { FoodCatalogueBrowser } from "@/components/catalogue/food-catalogue-browser";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { listFoodCatalogue } from "@/lib/database/catalogue";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Food catalogue",
  description:
    "Browse RasoiGo's Pune home-cooking catalogue by meal, dietary preference, and dish.",
};

export default async function FoodCataloguePage() {
  const supabase = await createClient();
  const catalogue = await listFoodCatalogue(supabase);

  return (
    <>
      <SiteHeader />
      <main className="portal-wash">
        <section className="mx-auto max-w-7xl px-4 pt-8 md:px-8 md:pt-12">
          <div className="border-primary-deep bg-primary-deep relative isolate grid overflow-hidden rounded-[2rem] border shadow-[0_28px_76px_rgba(46,40,42,0.16)] sm:rounded-[2.5rem] lg:min-h-[34rem] lg:grid-cols-[0.95fr_1.05fr]">
            <div className="relative z-10 flex items-center p-6 sm:p-9 lg:p-12">
              <div className="max-w-2xl">
                <p className="text-saffron mb-5 inline-flex items-center gap-2 text-xs font-extrabold tracking-[0.18em] uppercase">
                  <MapPin size={15} aria-hidden="true" />
                  Pune home-cooking catalogue
                </p>
                <h1 className="text-primary-foreground font-serif text-4xl leading-[1.05] tracking-[-0.035em] text-balance sm:text-5xl lg:text-6xl">
                  Choose the dishes that feel like home.
                </h1>
                <p className="text-on-primary-soft mt-5 max-w-xl text-base leading-relaxed sm:text-lg">
                  Browse dishes by meal and dietary preference. Optional
                  accompaniments and beverages are listed separately.
                </p>
                <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
                  <Link
                    href="#food-catalogue"
                    className="bg-background text-foreground hover:bg-sun-soft inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 py-3 font-bold shadow-sm transition-all hover:-translate-y-0.5"
                  >
                    Browse dishes <ArrowDown size={17} aria-hidden="true" />
                  </Link>
                  <Link
                    href="/how-it-works"
                    className="text-primary-foreground hover:text-saffron inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-5 py-3 font-bold transition-colors"
                  >
                    How it works <ArrowRight size={17} aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </div>
            <div className="relative min-h-64 overflow-hidden sm:min-h-80 lg:min-h-[34rem]">
              <Image
                src="https://images.unsplash.com/photo-1556911220-e15b29be8c8f?auto=format&fit=crop&w=1400&q=85"
                alt="A woman cooking in a bright home kitchen"
                fill
                preload
                unoptimized
                sizes="(max-width: 1024px) 100vw, 52vw"
                className="object-cover object-[58%_center]"
              />
              <div
                aria-hidden="true"
                className="from-primary-deep/65 lg:from-primary-deep/25 absolute inset-0 bg-gradient-to-t via-transparent to-transparent lg:bg-gradient-to-r lg:via-transparent lg:to-transparent"
              />
              <div className="border-background/70 bg-background/95 text-foreground absolute right-4 bottom-4 left-4 rounded-2xl border p-4 shadow-[0_16px_40px_rgba(20,12,22,0.18)] backdrop-blur-md sm:right-6 sm:bottom-6 sm:left-6">
                <p className="text-accent text-xs font-extrabold tracking-[0.16em] uppercase">
                  Made for your table
                </p>
                <p className="mt-1 font-serif text-xl sm:text-2xl">
                  Your ingredients. Your home. Your menu.
                </p>
              </div>
            </div>
          </div>
        </section>
        <section
          id="food-catalogue"
          aria-labelledby="browse-catalogue-heading"
          className="mx-auto max-w-7xl scroll-mt-6 px-4 pt-10 pb-12 md:px-8 md:pt-14 md:pb-20"
        >
          <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <p className="text-accent text-xs font-bold tracking-[0.18em] uppercase">
                Start exploring
              </p>
              <h2
                id="browse-catalogue-heading"
                className="mt-2 font-serif text-3xl leading-tight sm:text-4xl"
              >
                Browse the catalogue
              </h2>
            </div>
            <p className="text-muted-foreground max-w-lg text-sm leading-relaxed">
              Find a meal, narrow it down with filters, and explore dishes for
              your home.
            </p>
          </div>
          <div className="rg-surface overflow-hidden">
            <FoodCatalogueBrowser meals={catalogue} />
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
