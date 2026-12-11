import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { resolveRequestContext, verifySameOriginHeaders } from "@/lib/security/csrf";
import { getClientIpHash, jsonError } from "@/lib/security/guard";
import { requestPasswordResetWithSmtp } from "@/lib/services/auth/password-reset-service";

const RequestSchema = z.object({ email: z.string().email().max(120) }).strict();

export async function POST(req: NextRequest) {
  if (!verifySameOriginHeaders(req)) {
    return jsonError(403, "CSRF_VALIDATION_FAILED", "Origem inválida para recuperação de senha.");
  }
  const context = resolveRequestContext(req);
  try {
    const body = await parseJsonBody(req, RequestSchema);
    const originBase =
      context === "PLAYER" ? process.env.PLAYER_FRONTEND_BASE_URL || req.nextUrl.origin : req.nextUrl.origin;
    await requestPasswordResetWithSmtp(body.email, getClientIpHash(req), context, originBase);
    return NextResponse.json({
      accepted: true,
      message: "Se a conta existir no ambiente local, as instruções de redefinição foram enviadas.",
    });
  } catch (err) {
    return handleApiError(err);
  }
}
