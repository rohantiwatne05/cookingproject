import { z } from "zod";

const optionalAddressLine = (maxLength: number) =>
  z
    .string()
    .trim()
    .max(maxLength, `Use ${maxLength} characters or fewer.`)
    .transform((value) => value || null);

export const customerAddressSchema = z.object({
  label: z.string().trim().min(1, "Add a label for this address.").max(40),
  addressLine1: z
    .string()
    .trim()
    .min(3, "Enter a house, building, or flat address.")
    .max(200, "Use 200 characters or fewer."),
  addressLine2: optionalAddressLine(200),
  landmark: optionalAddressLine(100),
  city: z.string().trim().min(2, "Enter a city.").max(100),
  state: z.string().trim().min(2, "Enter a state.").max(100),
  postalCode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter a 6-digit PIN code."),
  serviceAreaId: z
    .union([z.uuid(), z.literal(""), z.null()])
    .optional()
    .transform((value) => value || null),
});

export const customerAddressIdSchema = z.uuid();

export type CustomerAddressInput = z.output<typeof customerAddressSchema>;
export type CustomerAddressFormValues = z.input<typeof customerAddressSchema>;
export type CustomerAddressField = keyof CustomerAddressFormValues;
