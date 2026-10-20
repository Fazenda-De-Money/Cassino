import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/http";
import { authorizeRequest } from "@/lib/security/guard";
import { getPlayerProfile } from "@/lib/services/pam-service";

export async function GET(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const auth = authorizeRequest(req, { permission: "pam:self:read", resourceOwnerId: id });
  if (!auth.ok) return auth.response;
  try {
    return NextResponse.json({ profile: getPlayerProfile(id) });
  } catch (err) {
    return handleApiError(err);
  }
}
