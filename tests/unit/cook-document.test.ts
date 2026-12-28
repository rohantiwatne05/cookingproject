import { describe, expect, it } from "vitest";
import {
  documentReviewSchema,
  validDocumentFile,
} from "@/lib/validation/cook-document";

describe("cook document validation", () => {
  it("accepts matching file signatures and restricts photos to images", () => {
    const pdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]);
    const png = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ]);
    expect(validDocumentFile("identity", "application/pdf", pdf)).toBe(true);
    expect(validDocumentFile("photo", "application/pdf", pdf)).toBe(false);
    expect(validDocumentFile("photo", "image/png", png)).toBe(true);
    expect(validDocumentFile("identity", "image/png", pdf)).toBe(false);
    expect(
      validDocumentFile("police", "application/pdf", new Uint8Array(750_001)),
    ).toBe(false);
  });

  it("accepts a document at the upload limit but rejects one byte more", () => {
    const pdf = new Uint8Array(750_000);
    pdf.set([0x25, 0x50, 0x44, 0x46, 0x2d]);
    expect(validDocumentFile("identity", "application/pdf", pdf)).toBe(true);
    const tooLarge = new Uint8Array(750_001);
    tooLarge.set(pdf.subarray(0, 5));
    expect(validDocumentFile("identity", "application/pdf", tooLarge)).toBe(
      false,
    );
  });

  it("rejects malformed or unsupported admin decisions", () => {
    expect(
      documentReviewSchema.safeParse({
        documentId: "not-an-id",
        decision: "approved",
        note: "",
        expiresOn: "",
      }).success,
    ).toBe(false);
    expect(
      documentReviewSchema.safeParse({
        documentId: "ea000000-0000-4000-8000-000000000001",
        decision: "revoked",
        note: "",
        expiresOn: "",
      }).success,
    ).toBe(false);
  });
});
