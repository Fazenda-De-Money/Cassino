import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { setAuthCookies } from "@/lib/security/csrf";
import { getClientIpHash, getUserAgentInfo } from "@/lib/security/guard";
import { loginUser } from "@/lib/services/auth-service";

const LoginSchema = z
  .object({
    email: z.string().email().max(120),
    password: z.string().min(1).max(128),
    totpCode: z.string().regex(/^\d{6}$/).optional(),
  })
  .strict();

export async function POST(req: NextRequest) {
  try {
    const body = await parseJsonBody(req, LoginSchema);
    const ua = getUserAgentInfo(req);
    const result = loginUser(body, {
      ipHash: getClientIpHash(req),
      uaHash: ua.hash,
      uaLabel: ua.label,
    });

    if (result.mfaRequired) {
      return NextResponse.json(
        { mfaRequired: true, mfaChallengeToken: result.mfaChallengeToken },
        { status: 200 },
      );
    }

    const res = NextResponse.json(
      {
        mfaRequired: false,
        user: result.tokens.user,
        csrfToken: result.tokens.csrfToken,
        sessionId: result.tokens.sessionId,
      },
      { status: 200 },
    );
    setAuthCookies(res, result.tokens, req);
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
