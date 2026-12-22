import { NextRequest, NextResponse } from "next/server";
import { generatePageAsset } from "@/lib/imageGen";
import { isAdminAuthenticated } from "@/lib/admin-auth";




export async function POST(req: NextRequest) {
  if (!isAdminAuthenticated(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let body: { slug?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }

  if (!body.slug) return NextResponse.json({ error: "Missing slug" }, { status: 400 });

  const result = await generatePageAsset(body.slug);
  if (!result.ok) return NextResponse.json({ ok: false, error: result.error }, { status: 500 });

  return NextResponse.json({ ok: true, url: result.url });
}

// OpenAI GPT Image models with reference images can exceed 60s — see generate-post-image.
export const maxDuration = 300;
