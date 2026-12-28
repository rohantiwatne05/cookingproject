"use server";

import { revalidatePath } from "next/cache";
import { requireCookSession } from "@/lib/supabase/cook-session";
import { requireAdminSession } from "@/lib/supabase/admin-session";
import { z } from "zod";
import {
  documentKindSchema,
  documentReviewSchema,
  MAX_COOK_DOCUMENT_BYTES,
  validDocumentFile,
} from "@/lib/validation/cook-document";

export type DocumentActionState = {
  status?: "success" | "error";
  message?: string;
};

export async function uploadCookDocument(
  _previous: DocumentActionState,
  formData: FormData,
): Promise<DocumentActionState> {
  const { supabase, userId } = await requireCookSession();
  const kind = documentKindSchema.safeParse(formData.get("kind"));
  const file = formData.get("file");
  if (
    !kind.success ||
    !(file instanceof File) ||
    file.size > MAX_COOK_DOCUMENT_BYTES
  ) {
    return { status: "error", message: "Choose a valid file under 750 KB." };
  }
  if (formData.get("masked") !== "yes") {
    return {
      status: "error",
      message: "Confirm that any Aadhaar number is masked.",
    };
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!validDocumentFile(kind.data, file.type, bytes)) {
    return {
      status: "error",
      message: "Choose a valid PDF, JPEG or PNG; photographs must be images.",
    };
  }

  const path = `${userId}/${crypto.randomUUID()}`;
  const { error: uploadError } = await supabase.storage
    .from("cook-documents")
    .upload(path, bytes, { contentType: file.type, upsert: false });
  if (uploadError) {
    return { status: "error", message: "Upload failed. Please try again." };
  }
  const { error } = await supabase.rpc("submit_cook_document", {
    p_kind: kind.data,
    p_object_path: path,
  });
  if (error) {
    return {
      status: "error",
      message:
        "Your file was uploaded but could not be submitted for review. Contact support.",
    };
  }
  revalidatePath("/cook/profile");
  revalidatePath("/admin/cook-verification");
  return { status: "success", message: "Document submitted for review." };
}

export async function reviewCookDocument(
  _previous: DocumentActionState,
  formData: FormData,
): Promise<DocumentActionState> {
  const { admin, userId } = await requireAdminSession();
  const parsed = documentReviewSchema.safeParse({
    documentId: formData.get("documentId"),
    decision: formData.get("decision"),
    note: formData.get("note") ?? "",
    expiresOn: formData.get("expiresOn") ?? "",
  });
  if (
    !parsed.success ||
    (parsed.data.decision !== "approved" && parsed.data.expiresOn)
  ) {
    return {
      status: "error",
      message: "Check the review details and try again.",
    };
  }
  const { error } = await admin.rpc("review_cook_document", {
    p_document_id: parsed.data.documentId,
    p_reviewer_id: userId,
    p_decision: parsed.data.decision,
    p_note: parsed.data.note || null,
    p_expires_on: parsed.data.expiresOn || null,
  });
  if (error) {
    return {
      status: "error",
      message: "Review could not be saved. Refresh and check your permissions.",
    };
  }
  revalidatePath("/admin/cook-verification");
  revalidatePath("/cook/profile");
  return { status: "success", message: "Document review saved." };
}

export async function deleteCookDocument(
  _previous: DocumentActionState,
  formData: FormData,
): Promise<DocumentActionState> {
  const { admin, userId } = await requireAdminSession();
  const parsed = z
    .object({
      id: z.uuid(),
      reason: z.string().trim().min(1).max(500),
    })
    .safeParse({
      id: formData.get("documentId"),
      reason: formData.get("reason"),
    });
  if (!parsed.success) {
    return { status: "error", message: "Enter a reason for deletion." };
  }
  const { data: document, error: loadError } = await admin
    .from("cook_documents")
    .select("object_path")
    .eq("id", parsed.data.id)
    .maybeSingle();
  if (loadError || !document) {
    return {
      status: "error",
      message: "Document not found. Refresh and retry.",
    };
  }
  const { error: revokeError } = await admin.rpc("review_cook_document", {
    p_document_id: parsed.data.id,
    p_reviewer_id: userId,
    p_decision: "revoked",
    p_note: parsed.data.reason,
    p_expires_on: null,
  });
  if (revokeError) {
    return {
      status: "error",
      message: "Could not revoke verification; the file was not deleted.",
    };
  }
  const { error: deleteError } = await admin.storage
    .from("cook-documents")
    .remove([document.object_path]);
  revalidatePath("/admin/cook-verification");
  revalidatePath("/cook/profile");
  if (deleteError) {
    return {
      status: "error",
      message: "Verification was revoked, but deletion failed. Retry deletion.",
    };
  }
  return {
    status: "success",
    message: "Document deleted and verification revoked.",
  };
}
