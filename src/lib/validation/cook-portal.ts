import { z } from "zod";
import {
  cookApplicationSchema,
  cookCuisines,
} from "@/lib/validation/cook-application";

const availabilityShape = cookApplicationSchema.shape;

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
  })
  .superRefine(({ availableFrom, availableTo }, context) => {
    if (availableFrom >= availableTo) {
      context.addIssue({
        code: "custom",
        message: "Availability must end after it starts.",
        path: ["availableTo"],
      });
    }
  });

export type CookProfileUpdate = z.infer<typeof cookProfileUpdateSchema>;
export type CookSkillsUpdate = z.infer<typeof cookSkillsUpdateSchema>;
export type CookAvailabilityUpdate = z.infer<
  typeof cookAvailabilityUpdateSchema
>;
