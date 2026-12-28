"use client";

import { useMemo, useState, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BadgeCheck,
  CalendarDays,
  ChefHat,
  LoaderCircle,
  Plus,
} from "lucide-react";
import {
  createCustomerBooking,
  previewOneTimeQuote,
  searchAvailableCooks,
  type AvailableCookOption,
} from "@/app/actions/customer-bookings";
import { FoodCatalogueBrowser } from "@/components/catalogue/food-catalogue-browser";
import type { CustomerAddress } from "@/lib/database/customer-addresses";
import type { BookingQuotePreview } from "@/lib/database/customer-bookings";
import type { CatalogueMeal } from "@/lib/catalogue/model";
import {
  getBookingRequestStorageKey,
  getOrCreateBookingRequestId,
} from "@/lib/booking-request-id";
import {
  formatIndianRupees,
  getBookingPricing,
  type ServiceBasePrices,
} from "@/lib/pricing";
import { BookingReviewSummary } from "@/components/portals/booking-review-summary";
import { MonthlyPackageEstimator } from "@/components/portals/monthly-package-estimator";
import {
  bookingPartySizeOptions,
  customerBookingRequestSchema,
  getBookingDurationMinutes,
  getBookingEndTime,
  getFirstRecurringVisitDate,
  getTodayInIndia,
  weeklyScheduleOptions,
  type BookingFrequency,
  type CustomerBookingRequest,
  type BookingMenuItemSnapshot,
} from "@/lib/validation/customer-booking";

type AssignmentMode = "choose" | "auto";

const frequencyOptions = [
  { value: "one_time", label: "One-time Visit", icon: CalendarDays },
  { value: "weekly", label: "Weekly Visit", icon: CalendarDays },
  { value: "monthly", label: "Monthly Visit", icon: CalendarDays },
] as const;

export function CustomerBookingForm({
  addresses,
  initialScheduleType,
  selectedDishIds,
  selectedExtraIds,
  selectedMenuItems: initialMenuItems,
  meals,
  basePrices,
  enabledDurations,
}: {
  addresses: CustomerAddress[];
  initialScheduleType: "one_time" | "recurring";
  selectedDishIds: string[];
  selectedExtraIds: string[];
  selectedMenuItems: BookingMenuItemSnapshot[];
  meals: CatalogueMeal[];
  basePrices: ServiceBasePrices;
  enabledDurations: number[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [selectedDishIdsState, setSelectedDishIdsState] =
    useState(selectedDishIds);
  const [selectedExtraIdsState, setSelectedExtraIdsState] =
    useState(selectedExtraIds);
  const [selectedMenuItems, setSelectedMenuItems] = useState(initialMenuItems);
  const [isAddingItems, setIsAddingItems] = useState(false);
  const [addressId, setAddressId] = useState(addresses[0]?.id ?? "");
  const [frequency, setFrequency] = useState<BookingFrequency>(
    initialScheduleType === "one_time" ? "one_time" : "weekly",
  );
  const [serviceDate, setServiceDate] = useState("");
  const [subscriptionStartDate, setSubscriptionStartDate] = useState("");
  const [weeklySchedule, setWeeklySchedule] = useState<
    "weekdays" | "weekends" | null
  >(initialScheduleType === "recurring" ? "weekdays" : null);
  const [startTime, setStartTime] = useState("09:00");
  const [partySize, setPartySize] = useState<number | null>(null);
  const [serviceDurationMinutes, setServiceDurationMinutes] = useState<
    number | null
  >(null);
  const [hasCookCandidates, setHasCookCandidates] = useState(false);
  const [cooks, setCooks] = useState<AvailableCookOption[] | null>(null);
  const [assignmentMode, setAssignmentMode] =
    useState<AssignmentMode>("choose");
  const [cookId, setCookId] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [isReviewing, setIsReviewing] = useState(false);
  const [reviewedQuote, setReviewedQuote] =
    useState<BookingQuotePreview | null>(null);
  const [requestId, setRequestId] = useState<string | null>(null);
  const [requestStorageKey, setRequestStorageKey] = useState<string | null>(null);
  const dishesById = useMemo(
    () =>
      new Map(
        meals.flatMap((meal) =>
          meal.subcategories.flatMap((subcategory) =>
            subcategory.dishes.map((dish) => [dish.id, dish] as const),
          ),
        ),
      ),
    [meals],
  );
  const extrasById = useMemo(
    () =>
      new Map(
        meals.flatMap((meal) =>
          meal.extras.map((extra) => [extra.id, extra] as const),
        ),
      ),
    [meals],
  );
  const requiresNonVegCook = selectedMenuItems.some(
    (item) => item.kind === "dish" && item.dietaryType === "non_vegetarian",
  );

  function invalidateSearch() {
    setCooks(null);
    setCookId("");
    setNotice(null);
    setIsReviewing(false);
    setReviewedQuote(null);
    setRequestId(null);
    setRequestStorageKey(null);
  }

  function invalidateScheduleSearch() {
    invalidateSearch();
    setPartySize(null);
    setServiceDurationMinutes(null);
    setHasCookCandidates(false);
  }

  function updateMenuSelection(dishIds: string[], extraIds: string[]) {
    setSelectedDishIdsState(dishIds);
    setSelectedExtraIdsState(extraIds);
    setSelectedMenuItems([
      ...dishIds.flatMap((id) => {
        const dish = dishesById.get(id);
        return dish
          ? [
              {
                kind: "dish" as const,
                id,
                name: dish.name,
                dietaryType: dish.dietary_type,
              },
            ]
          : [];
      }),
      ...extraIds.flatMap((id) => {
        const extra = extrasById.get(id);
        return extra ? [{ kind: "extra" as const, id, name: extra.name }] : [];
      }),
    ]);
    invalidateSearch();
  }

  function bookingRequest(
    requestedPartySize: number,
  ): CustomerBookingRequest | null {
    const result = customerBookingRequestSchema.safeParse({
      addressId,
      partySize: requestedPartySize,
      serviceDurationMinutes,
      frequency,
      serviceDate: frequency === "one_time" ? serviceDate : null,
      subscriptionStartDate:
        frequency === "one_time" ? null : subscriptionStartDate,
      weeklySchedule: frequency === "weekly" ? weeklySchedule : null,
      startTime,
    });

    if (!result.success) {
      setNotice(
        result.error.issues[0]?.message ??
          "Check your address and timing details.",
      );
      return null;
    }

    return result.data;
  }

  function findMinimumDurationCooks(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(null);
    const request = bookingRequest(1);
    if (!request) return;

    startTransition(async () => {
      const result = await searchAvailableCooks(request, requiresNonVegCook);
      if (result.error) {
        setNotice(result.error);
        return;
      }

      const availableCooks = result.cooks ?? [];
      setCooks(null);
      setCookId("");
      setAssignmentMode("choose");
      if (availableCooks.length === 0) {
        setNotice(
          result.error ??
            "No active cook matches your address and start time for at least 60 minutes. Please try another option later.",
        );
        setHasCookCandidates(false);
        return;
      }
      setHasCookCandidates(true);
      setPartySize(null);
    });
  }

  function findCooksForPartySize(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(null);
    if (partySize === null) {
      setNotice("Choose how many people will be eating.");
      return;
    }

    const request = bookingRequest(partySize);
    if (!request) return;

    startTransition(async () => {
      const result = await searchAvailableCooks(request, requiresNonVegCook);
      if (result.error) {
        setNotice(result.error);
        return;
      }

      const availableCooks = result.cooks ?? [];
      setCooks(availableCooks);
      setCookId("");
      setAssignmentMode("choose");
      if (availableCooks.length === 0) {
        setNotice(
          "No cook is available for this group size, address, and start time. Try a smaller group or another time.",
        );
      }
    });
  }

  function confirmBooking() {
    setNotice(null);
    if (partySize === null) {
      setNotice("Choose how many people will be eating.");
      return;
    }
    const request = bookingRequest(partySize);
    if (!request) return;

    startTransition(async () => {
      const result = await createCustomerBooking(
        request,
        {
          mode: assignmentMode,
          cookId: assignmentMode === "choose" ? cookId || null : null,
        },
        {
          dishIds: selectedDishIdsState,
          extraIds: selectedExtraIdsState,
        },
        reviewedQuote && requestId
          ? {
              requestId,
              basePrice: reviewedQuote.base_price,
              total: reviewedQuote.total,
            }
          : undefined,
      );

      if (result.error) {
        setNotice(result.error);
        if (result.error.includes("price changed")) {
          setIsReviewing(false);
          setReviewedQuote(null);
          setRequestId(null);
        }
        return;
      }
      if (!result.bookingId) {
        throw new Error("The confirmed booking response is missing its ID.");
      }

      if (requestStorageKey) {
        try {
          sessionStorage.removeItem(requestStorageKey);
        } catch (error) {
          if (!(error instanceof DOMException)) throw error;
          setNotice(
            "Your booking is confirmed. Open Bookings to view it; retry information could not be cleared.",
          );
          return;
        }
      }
      router.push("/customer/bookings");
    });
  }

  const selectedDuration =
    partySize === null
      ? null
      : (serviceDurationMinutes ?? getBookingDurationMinutes(partySize));
  const selectedWeeklySchedule = weeklyScheduleOptions.find(
    ({ value }) => value === weeklySchedule,
  );
  const firstRecurringVisitDate =
    frequency === "monthly"
      ? subscriptionStartDate || null
      : frequency === "weekly" && selectedWeeklySchedule
        ? getFirstRecurringVisitDate(subscriptionStartDate, [
            ...selectedWeeklySchedule.weekdays,
          ])
        : null;
  const bookingPricing = getBookingPricing(
    frequency,
    selectedDuration ?? 60,
    basePrices,
  );
  const selectedAddress = addresses.find((address) => address.id === addressId);
  const selectedCook = cooks?.find((cook) => cook.id === cookId) ?? null;
  const selectedEndTime =
    partySize === null
      ? null
      : getBookingEndTime(startTime, partySize, serviceDurationMinutes);

  if (addresses.length === 0) {
    return (
      <div className="mt-8 max-w-3xl">
        <MonthlyPackageEstimator enabledDurations={enabledDurations} />
        <div className="border-border bg-background mt-7 rounded-2xl border p-6">
          <p className="font-semibold">Add a service address first</p>
          <p className="text-muted-foreground mt-2 leading-relaxed">
            We use the address PIN code to find cooks who serve your area.
          </p>
          <Link
            href="/customer/addresses"
            className="text-primary mt-4 inline-flex font-bold underline underline-offset-4"
          >
            Manage saved addresses
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-8 max-w-3xl">
      <MonthlyPackageEstimator enabledDurations={enabledDurations} />
      <form
        onSubmit={
          hasCookCandidates ? findCooksForPartySize : findMinimumDurationCooks
        }
        className="mt-7 space-y-7"
      >
        <fieldset
          disabled={isPending}
          className="min-w-0 space-y-7 disabled:opacity-70"
        >
          <section
            aria-labelledby="booking-menu-heading"
            className="border-border bg-background rounded-2xl border p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="booking-menu-heading" className="font-semibold">
                Your menu choices
              </h2>
              <button
                type="button"
                aria-expanded={isAddingItems}
                aria-controls="booking-menu-catalogue"
                onClick={() => setIsAddingItems((current) => !current)}
                className="text-primary focus-visible:outline-primary inline-flex min-h-11 items-center gap-2 rounded-full px-3 font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                {isAddingItems ? "Done adding items" : "Add more items"}
                {!isAddingItems && <Plus size={18} aria-hidden="true" />}
              </button>
            </div>
            {selectedMenuItems.length > 0 ? (
              <ul className="text-muted-foreground mt-3 flex flex-wrap gap-2 text-sm">
                {selectedMenuItems.map((item) => (
                  <li
                    key={`${item.kind}-${item.id}`}
                    className="bg-muted rounded-full px-3 py-1.5"
                  >
                    {item.name}
                    {item.kind === "extra" ? " · optional extra" : ""}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground mt-3 text-sm">
                Add at least one dish or extra to continue.
              </p>
            )}
          </section>

          <section
            id="booking-menu-catalogue"
            aria-label="Add dishes or extras"
            hidden={!isAddingItems}
            className="border-border bg-background overflow-hidden rounded-2xl border"
          >
            {isAddingItems && (
              <FoodCatalogueBrowser
                meals={meals}
                initialSelectedDishIds={selectedDishIdsState}
                initialSelectedExtraIds={selectedExtraIdsState}
                onSelectionChange={updateMenuSelection}
              />
            )}
          </section>

          <div>
            <label htmlFor="booking-address" className="text-sm font-bold">
              Cooking address
            </label>
            <select
              id="booking-address"
              value={addressId}
              onChange={(event) => {
                invalidateScheduleSearch();
                setAddressId(event.target.value);
              }}
              className="rg-field mt-2"
              required
            >
              {addresses.map((address) => (
                <option key={address.id} value={address.id}>
                  {address.label} · {address.city} {address.postal_code}
                </option>
              ))}
            </select>
          </div>

          <fieldset>
            <legend className="text-sm font-bold">
              When do you need a cook?
            </legend>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              {frequencyOptions.map(({ value, label, icon: Icon }) => (
                <label
                  key={value}
                  className={`border-border flex cursor-pointer items-center gap-3 rounded-xl border p-4 ${
                    frequency === value ? "border-primary bg-muted" : ""
                  }`}
                >
                  <input
                    type="radio"
                    name="bookingFrequency"
                    value={value}
                    checked={frequency === value}
                    onChange={(event) => {
                      if (!event.target.checked) return;
                      invalidateScheduleSearch();
                      setFrequency(value);
                      setWeeklySchedule(value === "weekly" ? "weekdays" : null);
                      if (value === "one_time") {
                        setSubscriptionStartDate("");
                      } else {
                        setServiceDate("");
                      }
                    }}
                    className="accent-primary"
                  />
                  <Icon size={18} aria-hidden="true" />
                  <span className="font-semibold">{label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          {frequency === "weekly" && (
            <div>
              <label
                htmlFor="booking-weekly-schedule"
                className="text-sm font-bold"
              >
                Weekly schedule
              </label>
              <select
                id="booking-weekly-schedule"
                value={weeklySchedule ?? ""}
                onChange={(event) => {
                  invalidateScheduleSearch();
                  setWeeklySchedule(
                    event.target.value === "weekdays" ||
                      event.target.value === "weekends"
                      ? event.target.value
                      : null,
                  );
                }}
                required
                className="rg-field mt-2"
              >
                {weeklyScheduleOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <p className="text-muted-foreground mt-2 text-sm">
                Choose one fixed schedule for every week.
              </p>
            </div>
          )}

          {frequency === "one_time" ? (
            <div>
              <label htmlFor="booking-date" className="text-sm font-bold">
                Date
              </label>
              <input
                id="booking-date"
                type="date"
                min={getTodayInIndia()}
                value={serviceDate}
                onChange={(event) => {
                  invalidateScheduleSearch();
                  setServiceDate(event.target.value);
                }}
                required
                className="rg-field mt-2"
              />
            </div>
          ) : (
            <div>
              <div>
                <label
                  htmlFor="booking-subscription-start-date"
                  className="text-sm font-bold"
                >
                  {frequency === "weekly"
                    ? "Start weekly visits from"
                    : "Start monthly visits from"}
                </label>
                <input
                  id="booking-subscription-start-date"
                  type="date"
                  min={getTodayInIndia()}
                  value={subscriptionStartDate}
                  onChange={(event) => {
                    invalidateScheduleSearch();
                    setSubscriptionStartDate(event.target.value);
                  }}
                  required
                  className="rg-field mt-2"
                />
                <p className="text-muted-foreground mt-2 text-sm">
                  {frequency === "monthly"
                    ? "Visits repeat on this calendar date each month. If a month is shorter, the visit moves to its last day."
                    : "Visits follow the selected weekly schedule from this date."}
                </p>
                {frequency === "monthly" && (
                  <p className="text-muted-foreground mt-2 text-sm">
                    The assigned cook must be available all days of the week,
                    since the calendar date falls on different weekdays over
                    time.
                  </p>
                )}
                {firstRecurringVisitDate && (
                  <p className="text-primary mt-2 text-sm font-semibold">
                    First visit:{" "}
                    {new Intl.DateTimeFormat("en-IN", {
                      dateStyle: "full",
                      timeZone: "Asia/Kolkata",
                    }).format(
                      new Date(`${firstRecurringVisitDate}T00:00:00+05:30`),
                    )}
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="max-w-sm">
            <label htmlFor="booking-start-time" className="text-sm font-bold">
              Start time
            </label>
            <input
              id="booking-start-time"
              type="time"
              value={startTime}
              onChange={(event) => {
                invalidateScheduleSearch();
                setStartTime(event.target.value);
              }}
              required
              className="rg-field mt-2"
            />
          </div>
          <p className="text-muted-foreground -mt-4 text-sm">
            Times use India Standard Time.
          </p>

          {hasCookCandidates && (
            <section
              aria-labelledby="party-size-heading"
              className="border-border bg-background rounded-2xl border p-5"
            >
              <h2 id="party-size-heading" className="font-semibold">
                How many people will be eating?
              </h2>
              <label
                htmlFor="booking-party-size"
                className="mt-4 block text-sm font-bold"
              >
                Group size
              </label>
              <select
                id="booking-party-size"
                value={partySize ?? ""}
                onChange={(event) => {
                  invalidateSearch();
                  setPartySize(
                    event.target.value ? Number(event.target.value) : null,
                  );
                }}
                required
                className="rg-field mt-2"
              >
                <option value="" disabled>
                  Select number of people
                </option>
                {bookingPartySizeOptions.map(
                  ({ partySize: optionPartySize, durationMinutes }) => (
                    <option key={optionPartySize} value={optionPartySize}>
                      {optionPartySize}{" "}
                      {optionPartySize === 1 ? "person" : "people"} ·{" "}
                      {durationMinutes} min
                    </option>
                  ),
                )}
              </select>
              {enabledDurations.length > 0 && partySize !== null && (
                <div className="mt-4">
                  <label
                    htmlFor="booking-duration"
                    className="text-sm font-bold"
                  >
                    Cooking duration
                  </label>
                  <select
                    id="booking-duration"
                    className="rg-field mt-2"
                    value={serviceDurationMinutes ?? ""}
                    onChange={(event) => {
                      invalidateSearch();
                      setServiceDurationMinutes(
                        event.target.value ? Number(event.target.value) : null,
                      );
                    }}
                  >
                    <option value="">
                      Use group-size duration (
                      {getBookingDurationMinutes(partySize)} min)
                    </option>
                    {enabledDurations.map((minutes) => (
                      <option key={minutes} value={minutes}>
                        {minutes} min
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {selectedDuration !== null && (
                <>
                  <p className="text-muted-foreground mt-3 text-sm">
                    Estimated cooking time: {selectedDuration} minutes.
                  </p>
                  <div className="border-border bg-muted mt-4 rounded-xl border p-4">
                    <div className="flex flex-wrap items-end justify-between gap-4">
                      <div>
                        <p className="text-sm font-bold">
                          Estimated service price
                        </p>
                        <p className="text-muted-foreground mt-1 text-sm">
                          {bookingPricing.name} · {selectedDuration} min ·
                          groceries excluded
                        </p>
                      </div>
                      <p className="text-foreground font-serif text-2xl font-bold">
                        {formatIndianRupees(bookingPricing.launchPrice)}
                      </p>
                    </div>
                    <p className="text-muted-foreground mt-3 text-xs leading-relaxed">
                      Payment is not collected yet. This estimate is based on
                      the selected cooking duration. Taxes and fees are not
                      included.
                    </p>
                  </div>
                </>
              )}
              <p className="text-muted-foreground mt-2 text-sm">
                We&apos;ll check cook availability for this group size.
              </p>
            </section>
          )}

          <button
            type="submit"
            disabled={isPending || (hasCookCandidates && partySize === null)}
            className="rg-action rg-action--primary disabled:opacity-70"
          >
            {isPending
              ? "Checking cooks"
              : hasCookCandidates
                ? "Find cooks for this group"
                : "Find available cooks"}
            {isPending ? (
              <LoaderCircle
                size={18}
                aria-hidden="true"
                className="animate-spin"
              />
            ) : (
              <ChefHat size={18} aria-hidden="true" />
            )}
          </button>
        </fieldset>
      </form>

      {cooks && cooks.length > 0 && (
        <section
          aria-labelledby="assignment-heading"
          className="border-border mt-10 border-t pt-8"
        >
          <h2 id="assignment-heading" className="font-serif text-2xl">
            Choose how to find your cook
          </h2>
          {requiresNonVegCook && (
            <p className="text-primary mt-2 text-sm font-semibold">
              Non-vegetarian dishes selected. Only non-veg cooks are shown.
            </p>
          )}
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <label
              className={`border-border cursor-pointer rounded-2xl border p-5 ${
                assignmentMode === "choose" ? "border-primary bg-muted" : ""
              }`}
            >
              <input
                type="radio"
                name="assignmentMode"
                value="choose"
                checked={assignmentMode === "choose"}
                onChange={() => {
                  setAssignmentMode("choose");
                  setIsReviewing(false);
                }}
                className="accent-primary"
              />
              <span className="ml-3 font-bold">I&apos;ll choose a cook</span>
              <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
                Review the active cooks available for your request.
              </p>
            </label>
            <label
              className={`border-border cursor-pointer rounded-2xl border p-5 ${
                assignmentMode === "auto" ? "border-primary bg-muted" : ""
              }`}
            >
              <input
                type="radio"
                name="assignmentMode"
                value="auto"
                checked={assignmentMode === "auto"}
                onChange={() => {
                  setAssignmentMode("auto");
                  setCookId("");
                  setIsReviewing(false);
                }}
                className="accent-primary"
              />
              <span className="ml-3 font-bold">Auto-assign a cook</span>
              <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
                We assign an available cook with the fewest confirmed bookings.
              </p>
            </label>
          </div>

          {assignmentMode === "choose" && (
            <fieldset className="mt-6 space-y-3">
              <legend className="font-bold">Available cooks</legend>
              {cooks.map((cook) => (
                <article
                  key={cook.id}
                  className={`border-border rounded-2xl border p-4 sm:p-5 ${
                    cookId === cook.id ? "border-primary bg-muted" : ""
                  }`}
                >
                  <label className="flex cursor-pointer items-start gap-3">
                    <input
                      type="radio"
                      name="cookId"
                      value={cook.id}
                      checked={cookId === cook.id}
                      onChange={() => {
                        setCookId(cook.id);
                        setIsReviewing(false);
                      }}
                      className="accent-primary mt-1"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="font-bold">{cook.display_name}</span>
                        <span className="text-primary inline-flex items-center gap-1 text-xs font-bold">
                          <BadgeCheck size={14} aria-hidden="true" />
                          Verified
                        </span>
                      </span>
                      <span className="text-muted-foreground mt-1 block text-sm leading-relaxed">
                        {cook.supported_cuisines.join(", ")}
                        {" · "}
                        {cook.can_cook_non_veg
                          ? "Veg and non-veg"
                          : "Vegetarian"}
                      </span>
                      <span className="text-muted-foreground mt-2 block text-sm">
                        {cook.experience_years === null
                          ? "Experience not provided"
                          : `${cook.experience_years} ${
                              cook.experience_years === 1 ? "year" : "years"
                            } experience`}
                        {" · "}
                        {cook.completed_visits} completed{" "}
                        {cook.completed_visits === 1 ? "visit" : "visits"}
                      </span>
                    </span>
                  </label>
                  <details className="border-border mt-3 border-t pt-3">
                    <summary className="text-primary cursor-pointer text-sm font-bold">
                      View cook details
                    </summary>
                    <div className="text-muted-foreground mt-3 space-y-2 text-sm leading-relaxed">
                      {cook.bio && <p>{cook.bio}</p>}
                      <p>
                        Morning: {cook.available_from.slice(0, 5)}–
                        {cook.available_to.slice(0, 5)} IST
                        {cook.evening_available_from &&
                          cook.evening_available_to && (
                            <>
                              {" "}
                              · Evening:{" "}
                              {cook.evening_available_from.slice(0, 5)}–
                              {cook.evening_available_to.slice(0, 5)} IST
                            </>
                          )}
                      </p>
                      <p>
                        Service PIN codes:{" "}
                        {cook.service_postal_codes.join(", ")}
                      </p>
                    </div>
                  </details>
                </article>
              ))}
            </fieldset>
          )}

          {!isReviewing && (
            <button
              type="button"
              onClick={() => {
                if (partySize === null) {
                  setNotice("Choose how many people will be eating.");
                  return;
                }
                if (assignmentMode === "choose" && !cookId) {
                  setNotice("Choose a cook or use automatic assignment.");
                  return;
                }
                setNotice(null);
                if (frequency !== "one_time") {
                  setIsReviewing(true);
                  return;
                }
                const request = bookingRequest(partySize);
                if (!request) return;
                startTransition(async () => {
                  const result = await previewOneTimeQuote(request);
                  if (result.error || !result.quote) {
                    setNotice(result.error ?? "Unable to load the price.");
                    return;
                  }
                  const key = getBookingRequestStorageKey({
                    request,
                    assignmentMode,
                    cookId: assignmentMode === "choose" ? cookId : null,
                    dishIds: selectedDishIdsState,
                    extraIds: selectedExtraIdsState,
                  });
                  let id: string;
                  try {
                    id = getOrCreateBookingRequestId(
                      sessionStorage,
                      key,
                      () => crypto.randomUUID(),
                    );
                  } catch (error) {
                    if (!(error instanceof DOMException)) throw error;
                    setNotice(
                      "We couldn't save retry information. Allow browser session storage and try again.",
                    );
                    return;
                  }
                  setReviewedQuote(result.quote);
                  setRequestStorageKey(key);
                  setRequestId(id);
                  setIsReviewing(true);
                });
              }}
              disabled={
                isPending ||
                (assignmentMode === "choose" && cookId.length === 0)
              }
              className="rg-action rg-action--primary mt-6 disabled:cursor-not-allowed"
            >
              Review booking
              <ChefHat size={18} aria-hidden="true" />
            </button>
          )}
          <p className="text-muted-foreground mt-3 text-sm leading-relaxed">
            Your booking is confirmed only after the selected or auto-assigned
            cook is checked and reserved for this time.
          </p>
        </section>
      )}

      {isReviewing &&
        cooks &&
        cooks.length > 0 &&
        selectedAddress &&
        selectedEndTime &&
        selectedDuration !== null &&
        partySize !== null && (
          <BookingReviewSummary
            address={selectedAddress}
            frequency={frequency}
            serviceDate={serviceDate}
            subscriptionStartDate={subscriptionStartDate}
            weeklySchedule={weeklySchedule}
            firstRecurringVisitDate={firstRecurringVisitDate}
            startTime={startTime}
            endTime={selectedEndTime}
            partySize={partySize}
            durationMinutes={selectedDuration}
            menuItems={selectedMenuItems}
            cookName={selectedCook?.display_name ?? null}
            autoAssigned={assignmentMode === "auto"}
            pricing={bookingPricing}
            reviewedQuote={reviewedQuote}
            isPending={isPending}
            onConfirm={confirmBooking}
            onEdit={() => setIsReviewing(false)}
          />
        )}

      {notice && (
        <p
          role="alert"
          className="mt-5 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          {notice}
        </p>
      )}
      {!notice && cooks && cooks.length > 0 && (
        <p className="sr-only" role="status">
          {cooks.length} available {cooks.length === 1 ? "cook" : "cooks"}{" "}
          found.
        </p>
      )}
    </div>
  );
}
