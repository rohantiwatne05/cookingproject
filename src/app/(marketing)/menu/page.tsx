import type { Metadata } from "next";
import { Utensils } from "lucide-react";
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
          <div className="rg-surface relative isolate grid gap-8 overflow-hidden p-6 sm:p-9 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center lg:p-12">
            <span
              aria-hidden="true"
              className="bg-sage-soft/60 pointer-events-none absolute -top-20 -right-16 size-64 rounded-full"
            />
            <span
              aria-hidden="true"
              className="bg-sun-soft/50 pointer-events-none absolute right-36 -bottom-24 size-48 rounded-full"
            />
            <div className="relative">
              <p className="text-accent text-xs font-bold tracking-[0.18em] uppercase">
                Pune home-cooking catalogue
              </p>
              <h1 className="mt-4 max-w-3xl font-serif text-4xl leading-tight text-balance sm:text-5xl lg:text-6xl">
                Choose the dishes that feel like home.
              </h1>
              <p className="text-muted-foreground mt-5 max-w-2xl text-base leading-relaxed sm:text-lg">
                Browse dishes by meal and dietary preference, then select
                individual dishes. Optional accompaniments and beverages are
                listed separately.
              </p>
            </div>
            <div
              aria-hidden="true"
              className="border-primary/10 bg-card/80 text-primary relative hidden size-36 place-items-center rounded-full border shadow-sm lg:grid"
            >
              <span className="border-primary/10 absolute inset-3 rounded-full border" />
              <Utensils size={48} strokeWidth={1.4} />
            </div>
          </div>
        </section>
        <section className="mx-auto max-w-7xl px-4 pt-6 pb-12 md:px-8 md:pt-8 md:pb-20">
          <div className="rg-surface overflow-hidden">
            <FoodCatalogueBrowser meals={catalogue} />
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
