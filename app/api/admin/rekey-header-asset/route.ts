import { NextRequest, NextResponse } from "next/server";
import { rekeyExistingPageAsset } from "@/lib/imageGen";
import { isAdminAuthenticated } from "@/lib/admin-auth";




// POST { slug?: string }  — no slug = re-key all Bandit-mascot slots in one shot.
export async function POST(req: NextRequest) {
  if (!isAdminAuthenticated(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let body: { slug?: string } = {};
  try { body = await req.json(); } catch {}

  const slugs = body.slug
    ? [body.slug]
    : ["services", "service-area", "partners", "materials", "equipment", "wire"];

  const results = [];
  for (const slug of slugs) {
    const r = await rekeyExistingPageAsset(slug);
    results.push({ slug, ...r });
  }

  const anyFail = results.some((r) => !r.ok);
  return NextResponse.json({ ok: !anyFail, results }, { status: anyFail ? 207 : 200 });
}

export const maxDuration = 60;
