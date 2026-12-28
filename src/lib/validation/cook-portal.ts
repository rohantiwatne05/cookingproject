import { z } from "zod";
import {
  cookApplicationSchema,
  cookCuisines,
} from "@/lib/validation/cook-application";

const availabilityShape = cookApplicationSchema.shape;

export const cookLocalitiesSchema = z
  .object({
    serviceAreaIds: z.array(z.uuid()).min(1).max(100)
      .refine((ids) => new Set(ids).size === ids.length),
    primaryId: z.uuid(),
  })
  .refine((value) => value.serviceAreaIds.includes(value.primaryId));

export const cookProfileUpdateSchema = z.object({
  fullName: availabilityShape.fullName,
  experienceYears: availabilityShape.experienceYears,
  bio: availabilityShape.bio,
});

export const cookSkillsUpdateSchema = z.object({
  supportedCuisines: z
    .array(z.enum(cookCuisines))
    .min(1, "Choose at least one cuisine.")
    .refine((values) => new Set(values).size === values.length),
  canCookNonVeg: z.preprocess(
    (value) => value === "on" || value === true || value === "true",
    z.boolean(),
  ),
});

export const cookAvailabilityUpdateSchema = z
  .object({
    servicePostalCodes: availabilityShape.servicePostalCodes,
    availableWeekdays: availabilityShape.availableWeekdays,
    availableFrom: availabilityShape.availableFrom,
    availableTo: availabilityShape.availableTo,
    eveningFrom: availabilityShape.availableFrom,
    eveningTo: availabilityShape.availableTo,
  })
  .superRefine(
    ({ availableFrom, availableTo, eveningFrom, eveningTo }, context) => {
      if (
        availableFrom < "06:00" ||
        availableTo > "16:00" ||
        availableFrom >= availableTo
      ) {
        context.addIssue({
          code: "custom",
          message: "Choose morning hours between 6 am and 4 pm.",
          path: ["availableTo"],
        });
      }
      if (
        eveningFrom < "16:00" ||
        eveningTo > "21:00" ||
        eveningFrom >= eveningTo
      ) {
        context.addIssue({
          code: "custom",
          message: "Choose evening hours between 4 pm and 9 pm.",
          path: ["eveningTo"],
        });
      }
      const minutes = (time: string) => {
        const [hours, mins] = time.split(":").map(Number);
        return hours * 60 + mins;
      };
      if (
        minutes(availableTo) -
          minutes(availableFrom) +
          minutes(eveningTo) -
          minutes(eveningFrom) >
        480
      ) {
        context.addIssue({
          code: "custom",
          message: "The two windows can total no more than 8 hours.",
          path: ["eveningTo"],
        });
      }
    },
  );

export type CookProfileUpdate = z.infer<typeof cookProfileUpdateSchema>;
export type CookSkillsUpdate = z.infer<typeof cookSkillsUpdateSchema>;
export type CookAvailabilityUpdate = z.infer<
  typeof cookAvailabilityUpdateSchema
>;
