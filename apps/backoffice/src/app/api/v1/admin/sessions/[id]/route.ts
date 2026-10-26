import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { authorizeRequest, getClientIpHash } from "@/lib/security/guard";
import { revokeSessionAdmin } from "@/lib/services/admin-service";

const RevokeSchema = z.object({ reason: z.string().min(5).max(200) }).strict();

export async function DELETE(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = authorizeRequest(req, { requireAdmin: true, permission: "admin:sessions:revoke", requireMfaStepUp: true });
  if (!auth.ok) return auth.response;
  const { id } = await context.params;
  try {
    const body = await parseJsonBody(req, RevokeSchema);
    revokeSessionAdmin(auth.actor, id, body.reason, getClientIpHash(req));
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
