import { NextRequest, NextResponse } from "next/server";
import { generatePostImage } from "@/lib/imageGen";
import { isAdminAuthenticated } from "@/lib/admin-auth";


// Additional "server-to-server" secret for the auto-publish hook to call this
// route without a cookie (used by the approve-post flow).
const AUTOGEN_SECRET = process.env.AUTOGEN_SECRET;

function isAuthorized(req: NextRequest): boolean {
  if (isAdminAuthenticated(req)) return true;
  const header = req.headers.get("x-autogen-secret");
  if (AUTOGEN_SECRET && header === AUTOGEN_SECRET) {
    return true;
  }
  return false;
}




export async function POST(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { postId?: string; trigger?: string; promptOverride?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!body.postId) {
    return NextResponse.json({ error: "Missing postId" }, { status: 400 });
  }

  const trigger = (body.trigger ?? "manual") as "manual" | "auto_publish" | "backfill" | "bootstrap";

  const result = await generatePostImage({
    postId: body.postId,
    trigger,
    promptOverride: body.promptOverride,
  });

  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error }, { status: 500 });
  }

  return NextResponse.json({
    ok: true,
    imageUrl: result.imageUrl,
    prompt: result.prompt,
  });
}

// Run longer than the 10s Vercel default. OpenAI GPT Image models at high
// quality with reference images attached can take 60–120s, which silently
// killed the function at the old 60s cap (no log row, spinner forever).
// Pro plan allows up to 300s.
export const maxDuration = 300;
