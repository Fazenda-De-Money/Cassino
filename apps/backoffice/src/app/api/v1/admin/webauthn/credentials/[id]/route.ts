import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { authorizeRequest, getClientIpHash } from "@/lib/security/guard";
import { revokeAdminWebAuthnCredential } from "@/lib/services/auth/webauthn-service";

const Schema = z.object({ justification: z.string().trim().min(8).max(240) }).strict();

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = authorizeRequest(req, { requireAdmin: true, requireCsrf: true });
  if (!auth.ok) return auth.response;
  try {
    const { id } = await params;
    const body = await parseJsonBody(req, Schema);
    const credential = revokeAdminWebAuthnCredential(auth.actor, id, body.justification, getClientIpHash(req));
    return NextResponse.json({ ok: true, credential, totpPreserved: true });
  } catch (err) {
    return handleApiError(err);
  }
}
