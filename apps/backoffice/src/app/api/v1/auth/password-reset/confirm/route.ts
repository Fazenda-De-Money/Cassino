import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { verifySameOriginHeaders } from "@/lib/security/csrf";
import { getClientIpHash, jsonError } from "@/lib/security/guard";
import { confirmPasswordReset } from "@/lib/services/auth-service";

const ConfirmSchema = z
  .object({
    token: z.string().min(16).max(256),
    newPassword: z.string().min(10).max(128),
  })
  .strict();

export async function POST(req: NextRequest) {
  if (!verifySameOriginHeaders(req)) {
    return jsonError(403, "CSRF_VALIDATION_FAILED", "Origem inválida para confirmação de senha.");
  }
  try {
    const body = await parseJsonBody(req, ConfirmSchema);
    confirmPasswordReset(body.token, body.newPassword, getClientIpHash(req));
    return NextResponse.json({ ok: true, message: "Senha redefinida e todas as sessões anteriores revogadas." });
  } catch (err) {
    return handleApiError(err);
  }
}
