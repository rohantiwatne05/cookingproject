import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminSession } from "@/lib/supabase/admin-session";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { admin } = await requireAdminSession();
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) return new Response("Document not found.", { status: 404 });
  const { data, error } = await admin
    .from("cook_documents")
    .select("object_path")
    .eq("id", id.data)
    .maybeSingle();
  if (error) throw new Error("Unable to load document.", { cause: error });
  if (!data) return new Response("Document not found.", { status: 404 });
  const signed = await admin.storage
    .from("cook-documents")
    .createSignedUrl(data.object_path, 60);
  if (signed.error)
    throw new Error("Unable to open document.", { cause: signed.error });
  return NextResponse.redirect(signed.data.signedUrl, {
    headers: {
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}
