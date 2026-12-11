import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { authorizeRequest, getClientIpHash } from "@/lib/security/guard";
import { changeOwnPassword } from "@/lib/services/pam-service";

const ChangePwSchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword: z.string().min(12).max(128),
  })
  .strict();

export async function POST(req: NextRequest) {
  const auth = authorizeRequest(req, { permission: "pam:self:write" });
  if (!auth.ok) return auth.response;
  try {
    const body = await parseJsonBody(req, ChangePwSchema);
    changeOwnPassword(auth.actor, body.currentPassword, body.newPassword, getClientIpHash(req));
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
