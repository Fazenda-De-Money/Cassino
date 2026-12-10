import type { NextRequest } from "next/server";
import { forwardAuthenticatedPam } from "@/lib/server/auth-session";

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return forwardAuthenticatedPam(req, `/api/v1/pam/support/tickets/${encodeURIComponent(id)}/messages`, "POST");
}
