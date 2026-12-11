import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { authorizeRequest, getClientIpHash } from "@/lib/security/guard";
import { verifyAdminRegistration } from "@/lib/services/auth/webauthn-service";

const Schema = z
  .object({
    clientDataJSON: z.string().min(16).max(4096),
    attestationObject: z.string().min(16).max(8192),
    label: z.string().min(2).max(80).optional(),
    transports: z.array(z.string().max(32)).max(6).optional(),
  })
  .strict();

export async function POST(req: NextRequest) {
  const auth = authorizeRequest(req, { requireAdmin: true });
  if (!auth.ok) return auth.response;
  try {
    const body = await parseJsonBody(req, Schema);
    return NextResponse.json({ credential: verifyAdminRegistration(auth.actor, body, getClientIpHash(req)) }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
