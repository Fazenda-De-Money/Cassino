import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { authorizeRequest, getClientIpHash } from "@/lib/security/guard";
import { verifyAdminAuthentication } from "@/lib/services/auth/webauthn-service";

const Schema = z
  .object({
    credentialId: z.string().min(8).max(1024),
    clientDataJSON: z.string().min(16).max(4096),
    authenticatorData: z.string().min(32).max(2048),
    signature: z.string().min(32).max(2048),
  })
  .strict();

export async function POST(req: NextRequest) {
  const auth = authorizeRequest(req, { requireAdmin: true });
  if (!auth.ok) return auth.response;
  try {
    const body = await parseJsonBody(req, Schema);
    return NextResponse.json(verifyAdminAuthentication(auth.actor, body, getClientIpHash(req)));
  } catch (err) {
    return handleApiError(err);
  }
}
