import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { clearAuthCookies } from "@/lib/security/csrf";
import { authorizeRequest, getClientIpHash } from "@/lib/security/guard";
import { triggerVoluntarySuspension } from "@/lib/services/pam-service";

const SuspendSchema = z
  .object({
    days: z.number().int().min(1).max(90),
    reason: z.string().min(5).max(240),
  })
  .strict();

export async function POST(req: NextRequest) {
  const auth = authorizeRequest(req, { permission: "pam:self:write" });
  if (!auth.ok) return auth.response;
  try {
    const body = await parseJsonBody(req, SuspendSchema);
    const result = triggerVoluntarySuspension(auth.actor, body.days, body.reason, getClientIpHash(req));
    const res = NextResponse.json(result);
    clearAuthCookies(res, req);
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
