import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireCookSession: vi.fn(),
  requireAdminSession: vi.fn(),
  revalidatePath: vi.fn(),
}));
vi.mock("@/lib/supabase/cook-session", () => ({
  requireCookSession: mocks.requireCookSession,
}));
vi.mock("@/lib/supabase/admin-session", () => ({
  requireAdminSession: mocks.requireAdminSession,
}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));

import {
  deleteCookDocument,
  reviewCookDocument,
  uploadCookDocument,
} from "@/app/actions/cook-documents";

describe("cook document actions", () => {
  beforeEach(() => vi.resetAllMocks());

  it("requires an admin session before document review or deletion", async () => {
    mocks.requireAdminSession.mockRejectedValue(new Error("not admin"));
    await expect(reviewCookDocument({}, new FormData())).rejects.toThrow(
      "not admin",
    );
    await expect(deleteCookDocument({}, new FormData())).rejects.toThrow(
      "not admin",
    );
    expect(mocks.requireAdminSession).toHaveBeenCalledTimes(2);
  });

  it("does not upload a file without the masking confirmation", async () => {
    const upload = vi.fn();
    mocks.requireCookSession.mockResolvedValue({
      userId: "cook",
      supabase: { storage: { from: () => ({ upload }) } },
    });
    const form = new FormData();
    form.set("kind", "identity");
    form.set(
      "file",
      new File(["%PDF-"], "proof.pdf", { type: "application/pdf" }),
    );
    expect((await uploadCookDocument({}, form)).status).toBe("error");
    expect(upload).not.toHaveBeenCalled();
  });

  it("rejects oversized files before accessing document storage", async () => {
    const upload = vi.fn();
    mocks.requireCookSession.mockResolvedValue({
      userId: "cook",
      supabase: { storage: { from: () => ({ upload }) } },
    });
    const form = new FormData();
    form.set("kind", "identity");
    form.set("masked", "yes");
    form.set(
      "file",
      new File([new Uint8Array(750_001)], "proof.pdf", {
        type: "application/pdf",
      }),
    );
    expect(await uploadCookDocument({}, form)).toMatchObject({
      status: "error",
    });
    expect(upload).not.toHaveBeenCalled();
  });

  it("does not delete a file when revoking its verification fails", async () => {
    const remove = vi.fn();
    const rpc = vi.fn().mockResolvedValue({ error: new Error("failed") });
    mocks.requireAdminSession.mockResolvedValue({
      userId: "reviewer",
      admin: {
        from: () => ({
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: { object_path: "cook/document" },
                error: null,
              }),
            }),
          }),
        }),
        rpc,
        storage: { from: () => ({ remove }) },
      },
    });
    const form = new FormData();
    form.set("documentId", "b0000000-0000-4000-8000-000000000001");
    form.set("reason", "Manual deletion requested");

    expect(await deleteCookDocument({}, form)).toMatchObject({
      status: "error",
    });
    expect(rpc).toHaveBeenCalledWith(
      "review_cook_document",
      expect.objectContaining({ p_decision: "revoked" }),
    );
    expect(remove).not.toHaveBeenCalled();
  });
});
