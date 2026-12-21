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
  searchAvailableCooks,
  type AvailableCookOption,
} from "@/app/actions/customer-bookings";
import { FoodCatalogueBrowser } from "@/components/catalogue/food-catalogue-browser";
import type { CustomerAddress } from "@/lib/database/customer-addresses";
import type { CatalogueMeal } from "@/lib/catalogue/model";
import { formatIndianRupees, getBookingPricing } from "@/lib/pricing";
import { BookingReviewSummary } from "@/components/portals/booking-review-summary";
import {
  bookingPartySizeOptions,
  customerBookingRequestSchema,
  getBookingDurationMinutes,
  getBookingEndTime,
  getFirstRecurringVisitDate,
  getTodayInIndia,
  type BookingMenuItemSnapshot,
  type CustomerBookingRequest,
} from "@/lib/validation/customer-booking";

const weekdays = [
  { value: 1, label: "Monday" },
  { value: 2, label: "Tuesday" },
  { value: 3, label: "Wednesday" },
  { value: 4, label: "Thursday" },
  { value: 5, label: "Friday" },
  { value: 6, label: "Saturday" },
  { value: 7, label: "Sunday" },
];

type AssignmentMode = "choose" | "auto";

export function CustomerBookingForm({
  addresses,
  initialScheduleType,
  selectedDishIds,
  selectedExtraIds,
  selectedMenuItems: initialMenuItems,
  meals,
}: {
  addresses: CustomerAddress[];
  initialScheduleType: "one_time" | "recurring";
  selectedDishIds: string[];
  selectedExtraIds: string[];
  selectedMenuItems: BookingMenuItemSnapshot[];
  meals: CatalogueMeal[];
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
  const [scheduleType, setScheduleType] = useState(initialScheduleType);
  const [serviceDate, setServiceDate] = useState("");
  const [subscriptionStartDate, setSubscriptionStartDate] = useState("");
  const [selectedWeekdays, setSelectedWeekdays] = useState<number[]>([]);
  const [startTime, setStartTime] = useState("09:00");
  const [partySize, setPartySize] = useState<number | null>(null);
  const [hasCookCandidates, setHasCookCandidates] = useState(false);
  const [cooks, setCooks] = useState<AvailableCookOption[] | null>(null);
  const [assignmentMode, setAssignmentMode] =
    useState<AssignmentMode>("choose");
  const [cookId, setCookId] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [isReviewing, setIsReviewing] = useState(false);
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
  }

  function invalidateScheduleSearch() {
    invalidateSearch();
    setPartySize(null);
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
      scheduleType,
      serviceDate: scheduleType === "one_time" ? serviceDate : null,
      subscriptionStartDate:
        scheduleType === "recurring" ? subscriptionStartDate : null,
      weekdays: scheduleType === "recurring" ? selectedWeekdays : [],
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
      );

      if (result.error) {
        setNotice(result.error);
        return;
      }
      if (!result.bookingId) {
        throw new Error("The confirmed booking response is missing its ID.");
      }

      router.push("/customer/bookings");
    });
  }

  function toggleWeekday(day: number) {
    invalidateScheduleSearch();
    setSelectedWeekdays((current) =>
      current.includes(day)
        ? current.filter((value) => value !== day)
        : [...current, day].sort((a, b) => a - b),
    );
  }

  const selectedDuration =
    partySize === null ? null : getBookingDurationMinutes(partySize);
  const firstRecurringVisitDate = getFirstRecurringVisitDate(
    subscriptionStartDate,
    selectedWeekdays,
  );
  const bookingPricing = getBookingPricing(scheduleType);
  const selectedAddress = addresses.find((address) => address.id === addressId);
  const selectedCook = cooks?.find((cook) => cook.id === cookId) ?? null;
  const selectedEndTime =
    partySize === null ? null : getBookingEndTime(startTime, partySize);

  if (addresses.length === 0) {
    return (
      <div className="border-border bg-background mt-8 rounded-2xl border p-6">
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
    );
  }

  return (
    <div className="mt-8 max-w-3xl">
      <form
        onSubmit={
          hasCookCandidates ? findCooksForPartySize : findMinimumDurationCooks
        }
        className="space-y-7"
      >
        <fieldset
          disabled={isPending}
          className="space-y-7 disabled:opacity-70"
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
              className="border-border bg-background focus:border-primary mt-2 w-full rounded-xl border px-4 py-3"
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
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {[
                {
                  value: "one_time",
                  label: "One-time visit",
                  icon: CalendarDays,
                },
                {
                  value: "recurring",
                  label: "Recurring weekly",
                  icon: CalendarDays,
                },
              ].map(({ value, label, icon: Icon }) => (
                <label
                  key={value}
                  className={`border-border flex cursor-pointer items-center gap-3 rounded-xl border p-4 ${
                    scheduleType === value ? "border-primary bg-muted" : ""
                  }`}
                >
                  <input
                    type="radio"
                    name="scheduleType"
                    value={value}
                    checked={scheduleType === value}
                    onChange={(event) => {
                      if (!event.target.checked) return;
                      invalidateScheduleSearch();
                      setScheduleType(
                        value === "one_time" ? "one_time" : "recurring",
                      );
                    }}
                    className="accent-primary"
                  />
                  <Icon size={18} aria-hidden="true" />
                  <span className="font-semibold">{label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          {scheduleType === "one_time" ? (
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
                className="border-border bg-background mt-2 block w-full rounded-xl border px-4 py-3"
              />
            </div>
          ) : (
            <div className="space-y-6">
              <div>
                <label
                  htmlFor="booking-subscription-start-date"
                  className="text-sm font-bold"
                >
                  Start recurring visits from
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
                  className="border-border bg-background mt-2 block w-full rounded-xl border px-4 py-3"
                />
                <p className="text-muted-foreground mt-2 text-sm">
                  Selected weekdays before this date will not create visits.
                </p>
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
              <fieldset>
                <legend className="text-sm font-bold">
                  Choose recurring days
                </legend>
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {weekdays.map((day) => (
                    <label
                      key={day.value}
                      className="border-border flex items-center gap-2 rounded-xl border px-3 py-3 text-sm"
                    >
                      <input
                        type="checkbox"
                        checked={selectedWeekdays.includes(day.value)}
                        onChange={() => toggleWeekday(day.value)}
                        className="accent-primary"
                      />
                      {day.label}
                    </label>
                  ))}
                </div>
              </fieldset>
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
              className="border-border bg-background mt-2 block w-full rounded-xl border px-4 py-3"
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
                className="border-border bg-background focus:border-primary mt-2 w-full rounded-xl border px-4 py-3"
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
              {selectedDuration !== null && (
                <p className="text-muted-foreground mt-3 text-sm">
                  Estimated cooking time: {selectedDuration} minutes.
                </p>
              )}
              <p className="text-muted-foreground mt-2 text-sm">
                We&apos;ll check cook availability for this group size.
              </p>
            </section>
          )}

          <button
            type="submit"
            disabled={isPending || (hasCookCandidates && partySize === null)}
            className="bg-primary text-on-primary inline-flex items-center gap-2 rounded-full px-6 py-3 font-bold disabled:opacity-70"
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
          <div className="border-border bg-background rounded-2xl border p-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-sm font-bold">Launch service price</p>
                <p className="text-muted-foreground mt-1 text-sm">
                  {bookingPricing.name} · groceries excluded
                </p>
              </div>
              <p>
                <span className="text-muted-foreground text-sm line-through">
                  {formatIndianRupees(bookingPricing.originalPrice)}
                </span>
                <span className="text-foreground ml-2 font-serif text-2xl font-bold">
                  {formatIndianRupees(bookingPricing.launchPrice)}
                </span>
              </p>
            </div>
            <p className="text-muted-foreground mt-3 text-xs leading-relaxed">
              Payment is not collected yet. This amount confirms the applicable
              launch price before booking.
            </p>
          </div>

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
                        Available {cook.available_from.slice(0, 5)}–
                        {cook.available_to.slice(0, 5)} IST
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
                setIsReviewing(true);
              }}
              disabled={
                isPending ||
                (assignmentMode === "choose" && cookId.length === 0)
              }
              className="bg-primary text-on-primary mt-6 inline-flex items-center gap-2 rounded-full px-6 py-3 font-bold disabled:cursor-not-allowed disabled:opacity-70"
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
        partySize !== null && (
          <BookingReviewSummary
            address={selectedAddress}
            scheduleType={scheduleType}
            serviceDate={serviceDate}
            subscriptionStartDate={subscriptionStartDate}
            selectedWeekdays={selectedWeekdays}
            firstRecurringVisitDate={firstRecurringVisitDate}
            startTime={startTime}
            endTime={selectedEndTime}
            partySize={partySize}
            menuItems={selectedMenuItems}
            cookName={selectedCook?.display_name ?? null}
            autoAssigned={assignmentMode === "auto"}
            pricing={bookingPricing}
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
