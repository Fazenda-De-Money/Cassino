import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { getClientIpHash } from "@/lib/security/guard";
import { requestPasswordReset } from "@/lib/services/auth-service";

const RequestSchema = z.object({ email: z.string().email().max(120) }).strict();

export async function POST(req: NextRequest) {
  try {
    const body = await parseJsonBody(req, RequestSchema);
    requestPasswordReset(body.email, getClientIpHash(req));
    return NextResponse.json({
      accepted: true,
      message: "Se a conta existir no ambiente experimental, o token de redefinição foi registrado no outbox simulado.",
    });
  } catch (err) {
    return handleApiError(err);
  }
}
