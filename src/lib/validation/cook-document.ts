import { z } from "zod";

export const MAX_COOK_DOCUMENT_BYTES = 750_000;

export const documentKinds = [
  { value: "identity", label: "Government identity proof" },
  { value: "address", label: "Residential address proof" },
  { value: "police", label: "Police verification certificate" },
  { value: "photo", label: "Recent profile photograph" },
] as const;

export const documentKindSchema = z.enum([
  "identity",
  "address",
  "police",
  "photo",
]);

export const documentReviewSchema = z.object({
  documentId: z.uuid(),
  decision: z.enum(["approved", "rejected", "resubmit"]),
  note: z.string().trim().max(500),
  expiresOn: z.union([z.iso.date(), z.literal("")]),
});

export function validDocumentFile(
  kind: z.infer<typeof documentKindSchema>,
  type: string,
  bytes: Uint8Array,
) {
  if (bytes.length === 0 || bytes.length > MAX_COOK_DOCUMENT_BYTES)
    return false;
  const pdf =
    type === "application/pdf" &&
    [0x25, 0x50, 0x44, 0x46, 0x2d].every((v, i) => bytes[i] === v);
  const jpeg =
    type === "image/jpeg" && [0xff, 0xd8, 0xff].every((v, i) => bytes[i] === v);
  const png =
    type === "image/png" &&
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every(
      (v, i) => bytes[i] === v,
    );
  return jpeg || png || (kind !== "photo" && pdf);
}
