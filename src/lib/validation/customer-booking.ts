import { z } from "zod";

const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const weeklyScheduleWeekdays = {
  weekdays: [1, 2, 3, 4, 5],
  weekends: [6, 7],
} as const;

export const weeklyScheduleOptions = [
  {
    value: "weekdays",
    label: "Weekdays (Monday – Friday)",
    weekdays: weeklyScheduleWeekdays.weekdays,
  },
  {
    value: "weekends",
    label: "Weekends (Saturday – Sunday)",
    weekdays: weeklyScheduleWeekdays.weekends,
  },
] as const;

export type BookingFrequency = "one_time" | "weekly" | "monthly";

export type BookingScheduleRequest = {
  addressId: string;
  partySize: number;
  serviceDurationMinutes?: number | null;
  startTime: string;
  frequency: BookingFrequency;
  scheduleType: "one_time" | "recurring";
  serviceDate: string | null;
  subscriptionStartDate: string | null;
  weekdays: number[] | null;
};

export const bookingPartySizeOptions = [
  { partySize: 1, durationMinutes: 60 },
  { partySize: 2, durationMinutes: 60 },
  { partySize: 3, durationMinutes: 90 },
  { partySize: 4, durationMinutes: 90 },
  { partySize: 5, durationMinutes: 120 },
  { partySize: 6, durationMinutes: 120 },
  { partySize: 7, durationMinutes: 150 },
  { partySize: 8, durationMinutes: 150 },
] as const;

export function getTodayInIndia(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const values = Object.fromEntries(
    parts.map(({ type, value }) => [type, value]),
  );

  return `${values.year}-${values.month}-${values.day}`;
}

function toDateInputValue(date: Date) {
  return [
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, "0"),
    String(date.getUTCDate()).padStart(2, "0"),
  ].join("-");
}

export function getFirstRecurringVisitDate(
  startDate: string,
  weekdays: number[],
) {
  if (!startDate) return null;
  const [year, month, day] = startDate.split("-").map(Number);
  const start = Date.UTC(year, month - 1, day);

  for (let offset = 0; offset <= 7; offset += 1) {
    const candidate = new Date(start + offset * 86_400_000);
    if (weekdays.includes(candidate.getUTCDay() || 7)) {
      return toDateInputValue(candidate);
    }
  }

  return null;
}

export function getBookingDurationMinutes(partySize: number) {
  return (
    bookingPartySizeOptions.find((option) => option.partySize === partySize)
      ?.durationMinutes ?? null
  );
}

export function getEndTimeForDuration(
  startTime: string,
  durationMinutes: number | null,
) {
  const parsedStartTime = timeSchema.safeParse(startTime);
  if (
    !parsedStartTime.success ||
    durationMinutes === null ||
    !Number.isInteger(durationMinutes) ||
    durationMinutes <= 0
  )
    return null;

  const [hours, minutes] = parsedStartTime.data.split(":").map(Number);
  const totalMinutes = hours * 60 + minutes + durationMinutes;
  if (totalMinutes >= 24 * 60) return null;

  const endHours = Math.floor(totalMinutes / 60);
  const endMinutes = totalMinutes % 60;
  return `${String(endHours).padStart(2, "0")}:${String(endMinutes).padStart(2, "0")}`;
}

export function getBookingEndTime(
  startTime: string,
  partySize: number,
  optionalDuration?: number | null,
) {
  return getEndTimeForDuration(
    startTime,
    optionalDuration ?? getBookingDurationMinutes(partySize),
  );
}

const scheduleFields = {
  addressId: z.uuid(),
  partySize: z.number().int().min(1).max(8),
  serviceDurationMinutes: z
    .union([z.literal(90), z.literal(105), z.literal(120)])
    .nullable()
    .optional(),
  startTime: timeSchema,
};

export const customerBookingRequestSchema = z
  .discriminatedUnion("frequency", [
    z.object({
      ...scheduleFields,
      frequency: z.literal("one_time"),
      serviceDate: z.iso.date(),
      subscriptionStartDate: z.null(),
      weeklySchedule: z.null(),
    }),
    z.object({
      ...scheduleFields,
      frequency: z.literal("weekly"),
      serviceDate: z.null(),
      subscriptionStartDate: z.iso.date(),
      weeklySchedule: z.enum(["weekdays", "weekends"]),
    }),
    z.object({
      ...scheduleFields,
      frequency: z.literal("monthly"),
      serviceDate: z.null(),
      subscriptionStartDate: z.iso.date(),
      weeklySchedule: z.null(),
    }),
  ])
  .transform(
    (
      value,
    ): BookingScheduleRequest & {
      weeklySchedule: "weekdays" | "weekends" | null;
    } => ({
      ...value,
      scheduleType:
        value.frequency === "one_time"
          ? ("one_time" as const)
          : ("recurring" as const),
      weekdays:
        value.frequency === "weekly"
          ? [...weeklyScheduleWeekdays[value.weeklySchedule]]
          : null,
    }),
  )
  .refine(
    (value) =>
      getBookingEndTime(
        value.startTime,
        value.partySize,
        value.serviceDurationMinutes,
      ) !== null,
    {
      message:
        "Choose a start time that leaves enough time for this group before midnight.",
      path: ["startTime"],
    },
  );

export const customerBookingScheduleChangeSchema = z.discriminatedUnion(
  "scheduleType",
  [
    z.object({
      scheduleType: z.literal("one_time"),
      serviceDate: z.iso.date(),
      subscriptionStartDate: z.null(),
      startTime: timeSchema,
    }),
    z.object({
      scheduleType: z.literal("recurring"),
      serviceDate: z.null(),
      subscriptionStartDate: z.iso.date(),
      startTime: timeSchema,
    }),
  ],
);

const uniqueUuidArraySchema = z
  .array(z.uuid())
  .refine((ids) => new Set(ids).size === ids.length, {
    message: "Choose each menu item only once.",
  });

export const customerBookingMenuSelectionSchema = z
  .object({
    dishIds: uniqueUuidArraySchema,
    extraIds: uniqueUuidArraySchema,
  })
  .refine(({ dishIds }) => dishIds.length > 0, {
    message: "Choose at least one dish before creating a booking.",
    path: ["dishIds"],
  });

const bookingMenuItemSnapshotSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("dish"),
    id: z.uuid(),
    name: z.string().min(1),
    dietaryType: z.enum(["vegetarian", "egg", "non_vegetarian"]),
  }),
  z.object({
    kind: z.literal("extra"),
    id: z.uuid(),
    name: z.string().min(1),
  }),
]);

export const bookingMenuItemsSnapshotSchema = z.array(
  bookingMenuItemSnapshotSchema,
);

export type CustomerBookingMenuSelection = z.infer<
  typeof customerBookingMenuSelectionSchema
>;
export type BookingMenuItemSnapshot = z.infer<
  typeof bookingMenuItemSnapshotSchema
>;

export type CustomerBookingRequest = z.infer<
  typeof customerBookingRequestSchema
>;
export type CustomerBookingScheduleChange = z.infer<
  typeof customerBookingScheduleChangeSchema
>;
