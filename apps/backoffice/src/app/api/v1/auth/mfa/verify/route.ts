import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { setAuthCookies } from "@/lib/security/csrf";
import { getClientIpHash, getUserAgentInfo } from "@/lib/security/guard";
import { verifyMfaLoginChallenge } from "@/lib/services/auth-service";

const MfaVerifySchema = z
  .object({
    mfaChallengeToken: z.string().min(20),
    totpCode: z.string().regex(/^\d{6}$/),
  })
  .strict();

export async function POST(req: NextRequest) {
  try {
    const body = await parseJsonBody(req, MfaVerifySchema);
    const ua = getUserAgentInfo(req);
    const issued = verifyMfaLoginChallenge(body.mfaChallengeToken, body.totpCode, {
      ipHash: getClientIpHash(req),
      uaHash: ua.hash,
      uaLabel: ua.label,
    });
    const res = NextResponse.json(
      { user: issued.user, csrfToken: issued.csrfToken, sessionId: issued.sessionId },
      { status: 200 },
    );
    setAuthCookies(res, issued, req);
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
