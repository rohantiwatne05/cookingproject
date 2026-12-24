import { z } from "zod";

export const serviceAreaSchema = z.object({
  name: z.string().trim().min(1).max(100),
  city: z.string().trim().min(1).max(100),
  state: z.string().trim().min(1).max(100),
  postal_codes: z.array(z.string().regex(/^\d{6}$/)).max(100),
  is_active: z.boolean(),
});

export const serviceAreaRecordSchema = serviceAreaSchema.extend({
  id: z.uuid(),
  created_at: z.iso.datetime({ offset: true }),
});

export type ServiceArea = z.infer<typeof serviceAreaRecordSchema>;
