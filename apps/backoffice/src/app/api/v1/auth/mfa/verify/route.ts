import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { resolveRequestContext, setAuthCookies, verifySameOriginHeaders } from "@/lib/security/csrf";
import { getClientIpHash, getUserAgentInfo, jsonError } from "@/lib/security/guard";
import { requirePrivateAdminPerimeter } from "@/lib/security/private-admin-perimeter";
import { verifyMfaLoginChallenge } from "@/lib/services/auth-service";

const MfaVerifySchema = z
  .object({
    mfaChallengeToken: z.string().min(20),
    totpCode: z.string().regex(/^\d{6}$/),
  })
  .strict();

export async function POST(req: NextRequest) {
  if (!verifySameOriginHeaders(req)) {
    return jsonError(403, "CSRF_VALIDATION_FAILED", "Origem inválida para verificação MFA.");
  }
  const context = resolveRequestContext(req);
  if (context === "ADMIN") {
    const perimeterBlock = requirePrivateAdminPerimeter(req);
    if (perimeterBlock) return perimeterBlock;
  }
  try {
    const body = await parseJsonBody(req, MfaVerifySchema);
    const ua = getUserAgentInfo(req);
    const issued = verifyMfaLoginChallenge(
      body.mfaChallengeToken,
      body.totpCode,
      {
        ipHash: getClientIpHash(req),
        uaHash: ua.hash,
        uaLabel: ua.label,
      },
      context,
    );
    const res = NextResponse.json(
      { user: issued.user, csrfToken: issued.csrfToken, sessionId: issued.sessionId },
      { status: 200 },
    );
    setAuthCookies(res, issued, req, context);
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
