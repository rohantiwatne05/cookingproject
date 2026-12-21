"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight,
  Check,
  Coffee,
  Egg,
  Grid2X2,
  LayoutGrid,
  Leaf,
  Plus,
  Search,
  Utensils,
} from "lucide-react";
import {
  catalogueCategoryImages,
  catalogueDishImages,
} from "@/lib/catalogue/dish-images";
import type {
  CatalogueMeal,
  DietaryFilter,
  DietaryType,
} from "@/lib/catalogue/model";

const dietaryFilters: { value: DietaryFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "vegetarian", label: "Vegetarian" },
  { value: "egg", label: "Egg" },
  { value: "non_vegetarian", label: "Non-vegetarian" },
];

const dietaryLabels: Record<DietaryType, string> = {
  vegetarian: "Vegetarian",
  egg: "Egg",
  non_vegetarian: "Non-vegetarian",
};

type DishEntry = {
  id: string;
  name: string;
  dietary_type: DietaryType;
  mealName: string;
  subcategoryId: string;
  subcategoryName: string;
};

type ExtraEntry = {
  id: string;
  name: string;
  mealName: string;
};

function bookingHref(
  scheduleType: "one_time" | "recurring",
  dishIds: Set<string>,
  extraIds: Set<string>,
) {
  const searchParams = new URLSearchParams({ scheduleType });
  dishIds.forEach((id) => searchParams.append("dish", id));
  extraIds.forEach((id) => searchParams.append("extra", id));
  return `/customer/bookings/new?${searchParams.toString()}`;
}

export function FoodCatalogueBrowser({
  meals,
  bookingActions = false,
  initialSelectedDishIds = [],
  initialSelectedExtraIds = [],
  onSelectionChange,
}: {
  meals: CatalogueMeal[];
  bookingActions?: boolean;
  initialSelectedDishIds?: string[];
  initialSelectedExtraIds?: string[];
  onSelectionChange?: (dishIds: string[], extraIds: string[]) => void;
}) {
  const [activeCategory, setActiveCategory] = useState("all");
  const [dietaryFilter, setDietaryFilter] = useState<DietaryFilter>("all");
  const [subcategoryId, setSubcategoryId] = useState("all");
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<"grid" | "gallery">("grid");
  const [selectedDishIds, setSelectedDishIds] = useState(
    () => new Set(initialSelectedDishIds),
  );
  const [selectedExtraIds, setSelectedExtraIds] = useState(
    () => new Set(initialSelectedExtraIds),
  );
  const [unavailableImageSources, setUnavailableImageSources] = useState(
    () => new Set<string>(),
  );

  const activeMeal = meals.find((meal) => meal.id === activeCategory);
  const showingExtras = activeCategory === "extras";
  const dishEntries = useMemo(() => {
    const uniqueDishes = new Map<string, DishEntry>();
    for (const meal of meals) {
      for (const subcategory of meal.subcategories) {
        for (const dish of subcategory.dishes) {
          if (!uniqueDishes.has(dish.id)) {
            uniqueDishes.set(dish.id, {
              id: dish.id,
              name: dish.name,
              dietary_type: dish.dietary_type,
              mealName: meal.name,
              subcategoryId: subcategory.id,
              subcategoryName: subcategory.name,
            });
          }
        }
      }
    }
    return [...uniqueDishes.values()].sort((left, right) =>
      left.name.localeCompare(right.name),
    );
  }, [meals]);

  const extraEntries = useMemo(
    () =>
      meals
        .flatMap((meal) =>
          meal.extras.map((extra) => ({
            id: extra.id,
            name: extra.name,
            mealName: meal.name,
          })),
        )
        .sort((left, right) => left.name.localeCompare(right.name)),
    [meals],
  );

  const activeDishes = activeMeal
    ? activeMeal.subcategories.flatMap((subcategory) =>
        subcategory.dishes.map((dish) => ({
          id: dish.id,
          name: dish.name,
          dietary_type: dish.dietary_type,
          mealName: activeMeal.name,
          subcategoryId: subcategory.id,
          subcategoryName: subcategory.name,
        })),
      )
    : dishEntries;
  const subcategories = activeMeal
    ? activeMeal.subcategories.map((subcategory) => ({
        id: subcategory.id,
        label: subcategory.name,
      }))
    : meals.flatMap((meal) =>
        meal.subcategories.map((subcategory) => ({
          id: subcategory.id,
          label: `${meal.name} · ${subcategory.name}`,
        })),
      );
  const normalizedSearch = search.trim().toLocaleLowerCase("en");
  const visibleDishes = showingExtras
    ? []
    : activeDishes.filter(
        (dish) =>
          (dietaryFilter === "all" || dish.dietary_type === dietaryFilter) &&
          (subcategoryId === "all" || dish.subcategoryId === subcategoryId) &&
          (!normalizedSearch ||
            dish.name.toLocaleLowerCase("en").includes(normalizedSearch)),
      );
  const visibleExtras = showingExtras
    ? extraEntries.filter((extra) =>
        extra.name.toLocaleLowerCase("en").includes(normalizedSearch),
      )
    : [];
  const selectionCount = selectedDishIds.size + selectedExtraIds.size;

  function selectCategory(categoryId: string) {
    setActiveCategory(categoryId);
    setSubcategoryId("all");
    if (categoryId === "extras") setDietaryFilter("all");
  }

  function toggleSelection(current: Set<string>, id: string) {
    const next = new Set(current);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  }

  function categoryIcon(categoryId: string) {
    if (categoryId === "all")
      return <LayoutGrid size={21} aria-hidden="true" />;
    if (categoryId === "extras") return <Plus size={21} aria-hidden="true" />;
    if (categoryId === "breakfast" || categoryId === "high_tea") {
      return <Coffee size={21} aria-hidden="true" />;
    }
    return <Utensils size={21} aria-hidden="true" />;
  }

  function renderDishCard(dish: DishEntry) {
    const selected = selectedDishIds.has(dish.id);
    const dishPhoto = catalogueDishImages[dish.name];
    const showDishPhoto =
      dishPhoto && !unavailableImageSources.has(dishPhoto.src);
    const placeholderColor =
      dish.dietary_type === "vegetarian"
        ? "bg-sage-soft"
        : dish.dietary_type === "egg"
          ? "bg-sun-soft"
          : "bg-clay-soft";

    return (
      <li key={dish.id}>
        <button
          type="button"
          aria-pressed={selected}
          aria-label={`${selected ? "Remove" : "Add"} ${dish.name} ${
            selected ? "from" : "to"
          } your menu`}
          onClick={() => {
            const nextDishIds = toggleSelection(selectedDishIds, dish.id);
            setSelectedDishIds(nextDishIds);
            onSelectionChange?.([...nextDishIds], [...selectedExtraIds]);
          }}
          className={`group rg-card focus-visible:outline-primary flex h-full w-full flex-col overflow-hidden text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 ${
            selected
              ? "ring-primary ring-offset-background ring-2 ring-offset-2"
              : "hover:bg-muted"
          }`}
        >
          <span
            className={`relative grid w-full place-items-center overflow-hidden ${
              viewMode === "gallery" ? "aspect-[16/10]" : "aspect-[4/3]"
            } ${showDishPhoto ? "bg-muted" : placeholderColor}`}
          >
            {showDishPhoto ? (
              <Image
                src={dishPhoto.src}
                alt={dishPhoto.alt}
                fill
                sizes={
                  viewMode === "gallery"
                    ? "(max-width: 640px) 100vw, (max-width: 1280px) 50vw, 33vw"
                    : "(max-width: 640px) 50vw, (max-width: 1280px) 33vw, 25vw"
                }
                className="object-cover transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none"
                onError={() =>
                  setUnavailableImageSources((current) =>
                    new Set(current).add(dishPhoto.src),
                  )
                }
              />
            ) : (
              <span aria-hidden="true">
                <span className="border-primary/10 bg-background/30 absolute size-20 rounded-full border sm:size-24" />
                <span className="bg-card/85 text-primary border-primary/15 relative grid size-14 place-items-center rounded-full border shadow-sm">
                  <Utensils size={24} strokeWidth={1.6} />
                </span>
              </span>
            )}
            {showDishPhoto && (
              <span
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-black/25 to-transparent"
              />
            )}
            <span
              aria-hidden="true"
              className={`absolute top-3 right-3 grid size-8 place-items-center rounded-full ${
                selected
                  ? "bg-primary text-on-primary"
                  : "bg-background/90 text-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
              }`}
            >
              {selected ? <Check size={17} /> : <Plus size={17} />}
            </span>
          </span>
          <span className="flex flex-1 flex-col p-3.5 sm:p-4">
            <span className="leading-snug font-semibold">{dish.name}</span>
            <span className="text-muted-foreground mt-1 text-xs">
              {dish.mealName} · {dish.subcategoryName}
            </span>
            <span className="text-foreground mt-3 inline-flex items-center gap-2 self-start text-xs font-semibold">
              <span
                aria-hidden="true"
                className={`grid size-4 place-items-center rounded-sm border ${
                  dish.dietary_type === "vegetarian"
                    ? "border-green-700"
                    : "border-red-700"
                }`}
              >
                <span
                  className={`size-2 rounded-full ${
                    dish.dietary_type === "vegetarian"
                      ? "bg-green-700"
                      : dish.dietary_type === "egg"
                        ? "bg-amber-700"
                        : "bg-red-700"
                  }`}
                />
              </span>
              {dietaryLabels[dish.dietary_type]}
            </span>
          </span>
        </button>
      </li>
    );
  }

  function renderExtraCard(extra: ExtraEntry) {
    const selected = selectedExtraIds.has(extra.id);

    return (
      <li key={extra.id}>
        <button
          type="button"
          aria-pressed={selected}
          aria-label={`${selected ? "Remove" : "Add"} ${extra.name} ${
            selected ? "from" : "to"
          } your menu`}
          onClick={() => {
            const nextExtraIds = toggleSelection(selectedExtraIds, extra.id);
            setSelectedExtraIds(nextExtraIds);
            onSelectionChange?.([...selectedDishIds], [...nextExtraIds]);
          }}
          className={`bg-card focus-visible:outline-primary flex h-full w-full items-center gap-4 rounded-2xl p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 ${
            selected
              ? "ring-primary ring-offset-background ring-2 ring-offset-2"
              : "hover:bg-muted"
          }`}
        >
          <span className="bg-muted text-primary grid size-14 shrink-0 place-items-center rounded-xl">
            <Plus size={22} aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">{extra.name}</span>
            <span className="text-muted-foreground mt-1 block text-xs">
              Optional extra · {extra.mealName}
            </span>
          </span>
          <span className="bg-muted text-primary grid size-8 shrink-0 place-items-center rounded-full">
            {selected ? (
              <Check size={17} aria-hidden="true" />
            ) : (
              <Plus size={17} aria-hidden="true" />
            )}
          </span>
        </button>
      </li>
    );
  }

  const hasSelection = selectionCount > 0;
  const scheduleHref = bookingHref(
    "recurring",
    selectedDishIds,
    selectedExtraIds,
  );
  const instantHref = bookingHref(
    "one_time",
    selectedDishIds,
    selectedExtraIds,
  );
  const actionClassName =
    "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50 sm:min-w-48";

  return (
    <div
      className={`mx-auto w-full max-w-[1440px] min-w-0 ${
        bookingActions ? "mt-8 pb-32 sm:pb-28" : "p-4 sm:p-6"
      }`}
    >
      <nav
        aria-label="Menu categories"
        className="border-border mb-5 min-w-0 border-b pb-3"
      >
        <div className="flex min-w-0 gap-2 overflow-x-auto pb-1">
          {[
            { id: "all", name: "All" },
            ...meals.map((meal) => ({ id: meal.id, name: meal.name })),
            { id: "extras", name: "Extras" },
          ].map((category) => {
            const active = activeCategory === category.id;
            const categoryPhoto = catalogueCategoryImages[category.id];
            return (
              <button
                key={category.id}
                type="button"
                aria-pressed={active}
                onClick={() => selectCategory(category.id)}
                className={`focus-visible:outline-primary inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 ${
                  active
                    ? "border-primary bg-primary text-on-primary shadow-sm"
                    : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                <span className="relative grid size-7 shrink-0 place-items-center overflow-hidden rounded-full">
                  {categoryPhoto &&
                  !unavailableImageSources.has(categoryPhoto.src) ? (
                    <Image
                      src={categoryPhoto.src}
                      alt=""
                      fill
                      sizes="28px"
                      className="object-cover"
                      onError={() =>
                        setUnavailableImageSources((current) =>
                          new Set(current).add(categoryPhoto.src),
                        )
                      }
                    />
                  ) : (
                    categoryIcon(category.id)
                  )}
                </span>
                <span className="whitespace-nowrap">{category.name}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <section aria-label="Menu items" className="min-w-0">
        <div className="flex flex-col gap-4">
          <label className="border-border bg-card flex min-h-14 items-center gap-3 rounded-2xl border px-4 sm:px-5">
            <Search
              size={21}
              aria-hidden="true"
              className="text-muted-foreground shrink-0"
            />
            <span className="text-sm font-bold">Search dishes</span>
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search for a dish"
              className="placeholder:text-muted-foreground min-w-0 flex-1 bg-transparent text-base outline-none"
            />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2" aria-label="Dietary filters">
              {dietaryFilters.map((filter) => {
                const active = dietaryFilter === filter.value;
                const Icon =
                  filter.value === "vegetarian"
                    ? Leaf
                    : filter.value === "egg"
                      ? Egg
                      : filter.value === "non_vegetarian"
                        ? Utensils
                        : LayoutGrid;
                return (
                  <button
                    key={filter.value}
                    type="button"
                    aria-label={filter.label}
                    aria-pressed={active}
                    disabled={showingExtras && filter.value !== "all"}
                    onClick={() => setDietaryFilter(filter.value)}
                    className={`focus-visible:outline-primary inline-flex min-h-11 items-center gap-2 rounded-full border px-3 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-45 sm:px-4 sm:text-sm ${
                      active
                        ? "border-primary bg-primary text-on-primary"
                        : "border-border bg-card text-foreground hover:bg-muted"
                    }`}
                  >
                    <Icon size={16} aria-hidden="true" />
                    <span className="hidden sm:inline">{filter.label}</span>
                  </button>
                );
              })}
            </div>

            <div
              role="group"
              aria-label="Menu display"
              className="border-border bg-card flex rounded-xl border p-1"
            >
              <button
                type="button"
                aria-pressed={viewMode === "gallery"}
                onClick={() => setViewMode("gallery")}
                className={`focus-visible:outline-primary min-h-11 rounded-lg px-3 text-xs font-semibold transition-colors focus-visible:outline-2 sm:text-sm ${
                  viewMode === "gallery"
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Gallery
              </button>
              <button
                type="button"
                aria-pressed={viewMode === "grid"}
                onClick={() => setViewMode("grid")}
                className={`focus-visible:outline-primary inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors focus-visible:outline-2 sm:text-sm ${
                  viewMode === "grid"
                    ? "bg-primary text-on-primary"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Grid2X2 size={15} aria-hidden="true" />
                Grid
              </button>
            </div>
          </div>

          {!showingExtras && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex w-full min-w-0 flex-wrap items-center gap-3 text-sm font-semibold sm:w-auto">
                <span className="shrink-0">Subcategory</span>
                <select
                  value={subcategoryId}
                  onChange={(event) => setSubcategoryId(event.target.value)}
                  className="border-border bg-card min-h-11 w-full max-w-full min-w-0 rounded-xl border px-3 text-sm sm:w-auto sm:max-w-[min(62vw,24rem)]"
                  aria-label="Filter by subcategory"
                >
                  <option value="all">All subcategories</option>
                  {subcategories.map((subcategory) => (
                    <option key={subcategory.id} value={subcategory.id}>
                      {subcategory.label}
                    </option>
                  ))}
                </select>
              </label>
              <p className="text-muted-foreground text-xs">
                {visibleDishes.length}{" "}
                {visibleDishes.length === 1 ? "dish" : "dishes"}
                {selectionCount > 0 && ` · ${selectionCount} selected`}
              </p>
            </div>
          )}

          {showingExtras && (
            <p className="text-muted-foreground text-sm">
              Optional accompaniments and beverages are listed separately.
              Dietary classifications aren&apos;t provided for these extras.
            </p>
          )}

          {showingExtras ? (
            visibleExtras.length > 0 ? (
              <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {visibleExtras.map(renderExtraCard)}
              </ul>
            ) : (
              <p className="border-border bg-card rounded-2xl border p-6 text-sm">
                No optional extras match your search.
              </p>
            )
          ) : visibleDishes.length > 0 ? (
            <ul
              className={`grid gap-3 sm:gap-4 ${
                viewMode === "grid"
                  ? "grid-cols-2 md:grid-cols-3 xl:grid-cols-4"
                  : "grid-cols-1 sm:grid-cols-2 xl:grid-cols-3"
              }`}
            >
              {visibleDishes.map(renderDishCard)}
            </ul>
          ) : (
            <p className="border-border bg-card rounded-2xl border p-6 text-sm">
              No dishes match those filters. Try another meal or clear your
              search.
            </p>
          )}
        </div>
      </section>

      {bookingActions && (
        <footer className="border-border bg-background/95 fixed inset-x-0 bottom-0 z-30 border-t px-3 py-3 backdrop-blur-sm sm:px-6 sm:py-4">
          <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3">
            <p
              aria-live="polite"
              className="text-muted-foreground hidden text-sm sm:block"
            >
              {selectionCount === 0
                ? "Choose dishes or extras to continue"
                : `${selectionCount} ${
                    selectionCount === 1 ? "item" : "items"
                  } selected`}
            </p>
            <div className="grid w-full grid-cols-2 gap-3 sm:w-auto">
              {hasSelection ? (
                <Link
                  href={scheduleHref}
                  className={`${actionClassName} border-primary bg-background text-primary hover:bg-muted border`}
                >
                  Schedule <ArrowRight size={17} aria-hidden="true" />
                </Link>
              ) : (
                <button
                  type="button"
                  disabled
                  className={`${actionClassName} border-primary bg-background text-primary border`}
                >
                  Schedule
                </button>
              )}
              {hasSelection ? (
                <Link
                  href={instantHref}
                  className={`${actionClassName} bg-primary text-on-primary hover:bg-foreground`}
                >
                  Book Instant <ArrowRight size={17} aria-hidden="true" />
                </Link>
              ) : (
                <button
                  type="button"
                  disabled
                  className={`${actionClassName} bg-primary text-on-primary`}
                >
                  Book Instant
                </button>
              )}
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}
