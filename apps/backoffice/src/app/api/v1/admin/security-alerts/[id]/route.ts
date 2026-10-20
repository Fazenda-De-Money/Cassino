import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { authorizeRequest, getClientIpHash } from "@/lib/security/guard";
import { triageSecurityAlertAdmin } from "@/lib/services/admin-service";

const TriageSchema = z
  .object({
    status: z.enum(["INVESTIGATING", "RESOLVED", "FALSE_POSITIVE"]),
    resolutionNote: z.string().min(5).max(300),
  })
  .strict();

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = authorizeRequest(req, { requireAdmin: true, permission: "admin:alerts:triage" });
  if (!auth.ok) return auth.response;
  const { id } = await context.params;
  try {
    const body = await parseJsonBody(req, TriageSchema);
    return NextResponse.json({ alert: triageSecurityAlertAdmin(auth.actor, id, body, getClientIpHash(req)) });
  } catch (err) {
    return handleApiError(err);
  }
}
