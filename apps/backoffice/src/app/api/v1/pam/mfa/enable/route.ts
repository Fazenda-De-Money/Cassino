import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { authorizeRequest, getClientIpHash } from "@/lib/security/guard";
import { enableMfa } from "@/lib/services/pam-service";

const CodeSchema = z.object({ code: z.string().regex(/^\d{6}$/) }).strict();

export async function POST(req: NextRequest) {
  const auth = authorizeRequest(req, { permission: "pam:self:write" });
  if (!auth.ok) return auth.response;
  try {
    const body = await parseJsonBody(req, CodeSchema);
    enableMfa(auth.actor, body.code, getClientIpHash(req));
    return NextResponse.json({ ok: true, mfaEnabled: true });
  } catch (err) {
    return handleApiError(err);
  }
}
