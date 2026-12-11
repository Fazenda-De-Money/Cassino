import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { authorizeRequest, getClientIpHash } from "@/lib/security/guard";
import { reviewUserVerificationAdmin } from "@/lib/services/admin-service";

const ReviewSchema = z
  .object({
    kycStatus: z.enum(["PENDING_SIMULATED", "VERIFIED_SIMULATED", "MANUAL_REVIEW", "REJECTED_SIMULATED"]),
    eligibilityStatus: z.enum(["ELIGIBLE", "RESTRICTED_REGION", "SELF_EXCLUDED", "SUSPENDED"]),
    riskScore: z.number().int().min(0).max(100),
    justification: z.string().min(5).max(240),
  })
  .strict();

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = authorizeRequest(req, {
    requireAdmin: true,
    permission: "admin:verifications:review",
    requireMfaStepUp: true,
  });
  if (!auth.ok) return auth.response;
  const { id } = await context.params;
  try {
    const body = await parseJsonBody(req, ReviewSchema);
    const verification = reviewUserVerificationAdmin(auth.actor, id, body, getClientIpHash(req));
    return NextResponse.json({ verification }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return handleApiError(err);
  }
}
