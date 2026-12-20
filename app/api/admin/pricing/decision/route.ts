import { NextRequest, NextResponse } from "next/server";
import { isAdminPricingAuthenticated } from "@/lib/admin-pricing-auth";
import { decideSubmission } from "@/lib/vendor-pricing";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (!isAdminPricingAuthenticated(request)) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }
  const body = (await request.json().catch(() => ({}))) as {
    submissionId?: string;
    decision?: "approve" | "reject";
    margin?: number;
  };
  if (!body.submissionId || (body.decision !== "approve" && body.decision !== "reject")) {
    return NextResponse.json({ ok: false, error: "submissionId and decision are required." }, { status: 400 });
  }
  const margin = body.margin == null ? undefined : Number(body.margin);
  if (margin != null && (!Number.isFinite(margin) || margin <= 0 || margin >= 0.9)) {
    return NextResponse.json({ ok: false, error: "Margin must be between 0 and 0.9." }, { status: 400 });
  }
  try {
    const submission = await decideSubmission({
      submissionId: body.submissionId,
      decision: body.decision,
      margin,
      reviewedBy: "jason",
    });
    return NextResponse.json({ ok: true, id: submission.id, status: submission.status });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Unable to record decision." },
      { status: 400 }
    );
  }
}
