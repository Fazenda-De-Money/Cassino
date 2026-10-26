import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { authorizeRequest, getClientIpHash } from "@/lib/security/guard";
import { approveRequest } from "@/lib/services/maker-checker-service";

const DecideSchema = z.object({ note: z.string().min(3).max(240).default("Aprovado após conferência.") }).strict();

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = authorizeRequest(req, { requireAdmin: true, permission: "admin:approvals:decide", requireMfaStepUp: true });
  if (!auth.ok) return auth.response;
  const { id } = await context.params;
  try {
    const body = await parseJsonBody(req, DecideSchema);
    const approval = approveRequest(auth.actor, id, body.note ?? "Aprovado após conferência.", getClientIpHash(req));
    return NextResponse.json({ approval });
  } catch (err) {
    return handleApiError(err);
  }
}
