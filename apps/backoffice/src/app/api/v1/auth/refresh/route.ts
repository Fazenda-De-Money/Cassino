import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/http";
import { clearAuthCookies, REFRESH_COOKIE, setAuthCookies, verifySameOriginHeaders } from "@/lib/security/csrf";
import { getClientIpHash, jsonError } from "@/lib/security/guard";
import { refreshSession } from "@/lib/services/auth-service";

export async function POST(req: NextRequest) {
  if (!verifySameOriginHeaders(req)) {
    return jsonError(403, "CSRF_VALIDATION_FAILED", "Origem inválida para rotação de sessão.");
  }
  const rawRefresh = req.cookies.get(REFRESH_COOKIE)?.value;
  if (!rawRefresh) {
    return jsonError(401, "NO_REFRESH_TOKEN", "Refresh token ausente.");
  }
  try {
    const issued = refreshSession(rawRefresh, { ipHash: getClientIpHash(req) });
    const res = NextResponse.json(
      { user: issued.user, csrfToken: issued.csrfToken, sessionId: issued.sessionId },
      { status: 200 },
    );
    setAuthCookies(res, issued, req);
    return res;
  } catch (err) {
    const res = handleApiError(err);
    clearAuthCookies(res, req);
    return res;
  }
}
