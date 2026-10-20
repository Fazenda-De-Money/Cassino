import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/http";
import { authorizeRequest, getClientIpHash } from "@/lib/security/guard";
import { revokeOwnSession } from "@/lib/services/pam-service";

export async function DELETE(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = authorizeRequest(req, { permission: "pam:self:write" });
  if (!auth.ok) return auth.response;
  const { id } = await context.params;
  try {
    revokeOwnSession(auth.actor, id, getClientIpHash(req));
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
