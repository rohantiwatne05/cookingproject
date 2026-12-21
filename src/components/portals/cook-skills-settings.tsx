"use client";

import { useActionState } from "react";
import { ChefHat, LoaderCircle, Save } from "lucide-react";
import { updateCookSkills } from "@/app/actions/cook-portal";
import { cookCuisines } from "@/lib/validation/cook-application";
import type { Database } from "@/types/database";

type CookProfile = Database["public"]["Tables"]["cook_profiles"]["Row"];

export function CookSkillsSettings({
  profile,
}: {
  profile: Pick<CookProfile, "supported_cuisines" | "can_cook_non_veg">;
}) {
  const [state, action, pending] = useActionState(updateCookSkills, {});

  return (
    <form
      action={action}
      className="rg-card mt-8 max-w-3xl space-y-6 p-5 sm:p-7"
    >
      <div className="flex items-start gap-4">
        <span className="bg-sun-soft/70 text-warning-foreground grid size-11 shrink-0 place-items-center rounded-full">
          <ChefHat size={21} aria-hidden="true" />
        </span>
        <div>
          <h2 className="font-serif text-2xl">Cooking skills</h2>
          <p className="text-muted-foreground mt-1 text-sm">
            These choices affect which customers can book you.
          </p>
        </div>
      </div>

      {state.message && (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className={`rounded-xl border px-4 py-3 text-sm ${
            state.status === "error"
              ? "border-red-300 bg-red-50 text-red-900"
              : "border-primary/20 bg-sage-soft/35"
          }`}
        >
          {state.message}
        </p>
      )}

      <fieldset>
        <legend className="font-bold">Cuisines you prepare</legend>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {cookCuisines.map((cuisine) => (
            <label
              key={cuisine}
              className="border-border bg-background flex min-h-12 items-center gap-3 rounded-xl border px-4 py-3 text-sm font-medium"
            >
              <input
                type="checkbox"
                name="supportedCuisines"
                value={cuisine}
                defaultChecked={profile.supported_cuisines.includes(cuisine)}
                className="accent-primary size-4"
              />
              {cuisine}
            </label>
          ))}
        </div>
      </fieldset>

      <label className="border-border bg-background flex items-start gap-3 rounded-xl border p-4 text-sm">
        <input
          type="checkbox"
          name="canCookNonVeg"
          defaultChecked={profile.can_cook_non_veg}
          className="accent-primary mt-0.5 size-4 shrink-0"
        />
        <span>
          <span className="font-semibold">
            I can safely prepare non-vegetarian dishes
          </span>
          <span className="text-muted-foreground mt-1 block leading-relaxed">
            Select this only if you are comfortable preparing non-veg orders.
          </span>
        </span>
      </label>

      <button
        type="submit"
        disabled={pending}
        className="rg-action rg-action--primary disabled:opacity-60"
      >
        {pending ? (
          <LoaderCircle className="animate-spin" size={17} aria-hidden="true" />
        ) : (
          <Save size={17} aria-hidden="true" />
        )}
        {pending ? "Saving…" : "Save skills"}
      </button>
    </form>
  );
}
