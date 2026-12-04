import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { resolveRequestContext, verifySameOriginHeaders } from "@/lib/security/csrf";
import { getClientIpHash, jsonError } from "@/lib/security/guard";
import { requestPasswordReset } from "@/lib/services/auth-service";

const RequestSchema = z.object({ email: z.string().email().max(120) }).strict();

export async function POST(req: NextRequest) {
  if (!verifySameOriginHeaders(req)) {
    return jsonError(403, "CSRF_VALIDATION_FAILED", "Origem inválida para recuperação de senha.");
  }
  const context = resolveRequestContext(req);
  try {
    const body = await parseJsonBody(req, RequestSchema);
    requestPasswordReset(body.email, getClientIpHash(req), context);
    return NextResponse.json({
      accepted: true,
      message: "Se a conta existir no ambiente experimental, o token de redefinição foi registrado no outbox simulado.",
    });
  } catch (err) {
    return handleApiError(err);
  }
}
