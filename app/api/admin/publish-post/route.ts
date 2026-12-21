import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { isAdminAuthenticated } from "@/lib/admin-auth";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;

/**
 * Publish a draft from /admin/blog.
 *
 * Same field changes as the approve_blog_post RPC used by /api/approve-post:
 * status = published, published_at = now, review_token = null.
 * Does not read or write image_url, and does not generate an image.
 */
export async function POST(req: NextRequest) {
  if (!isAdminAuthenticated(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { postId?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON" }, { status: 400 });
  }

  const postId = typeof body.postId === "string" ? body.postId.trim() : "";
  if (!postId) {
    return NextResponse.json({ ok: false, error: "Missing postId" }, { status: 400 });
  }

  const sb = createClient(SUPABASE_URL, SERVICE_KEY);
  const { data: existing, error: loadError } = await sb
    .from("blog_posts")
    .select("id, status")
    .eq("id", postId)
    .maybeSingle();

  if (loadError) {
    return NextResponse.json({ ok: false, error: loadError.message }, { status: 500 });
  }
  if (!existing) {
    return NextResponse.json({ ok: false, error: "Post not found" }, { status: 404 });
  }
  if (existing.status !== "draft") {
    return NextResponse.json(
      { ok: false, error: "Only draft posts can be published" },
      { status: 409 }
    );
  }

  const { data: updated, error: updateError } = await sb
    .from("blog_posts")
    .update({
      status: "published",
      published_at: new Date().toISOString(),
      review_token: null,
    })
    .eq("id", postId)
    .eq("status", "draft")
    .select("id, slug, status, published_at")
    .maybeSingle();

  if (updateError) {
    return NextResponse.json({ ok: false, error: updateError.message }, { status: 500 });
  }
  if (!updated) {
    return NextResponse.json(
      { ok: false, error: "Only draft posts can be published" },
      { status: 409 }
    );
  }

  return NextResponse.json({ ok: true, post: updated });
}
