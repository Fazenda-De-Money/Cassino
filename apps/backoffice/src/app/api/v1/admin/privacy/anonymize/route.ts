import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { authorizeRequest, getClientIpHash } from "@/lib/security/guard";
import { anonymizeClosedAccount } from "@/lib/services/pam/privacy-lifecycle-service";

const Schema = z
  .object({
    targetUserId: z.string().min(4).max(120),
    justification: z.string().min(10).max(500),
  })
  .strict();

export async function POST(req: NextRequest) {
  const auth = authorizeRequest(req, {
    requireAdmin: true,
    allowRoles: ["COMPLIANCE", "SUPER_ADMIN"],
    permission: "admin:users:write",
  });
  if (!auth.ok) return auth.response;
  try {
    const body = await parseJsonBody(req, Schema);
    return NextResponse.json(anonymizeClosedAccount(auth.actor, body.targetUserId, body.justification, getClientIpHash(req)));
  } catch (err) {
    return handleApiError(err);
  }
}
