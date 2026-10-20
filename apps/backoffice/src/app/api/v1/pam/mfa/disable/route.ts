import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { authorizeRequest, getClientIpHash } from "@/lib/security/guard";
import { disableMfa } from "@/lib/services/pam-service";

const DisableSchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    code: z.string().regex(/^\d{6}$/),
  })
  .strict();

export async function POST(req: NextRequest) {
  const auth = authorizeRequest(req, { permission: "pam:self:write" });
  if (!auth.ok) return auth.response;
  try {
    const body = await parseJsonBody(req, DisableSchema);
    disableMfa(auth.actor, body.currentPassword, body.code, getClientIpHash(req));
    return NextResponse.json({ ok: true, mfaEnabled: false });
  } catch (err) {
    return handleApiError(err);
  }
}
