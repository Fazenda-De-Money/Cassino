import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/http";
import { authorizeRequest } from "@/lib/security/guard";
import { previewRetentionPolicy } from "@/lib/services/pam/privacy-lifecycle-service";

export async function GET(req: NextRequest) {
  const auth = authorizeRequest(req, {
    requireAdmin: true,
    allowRoles: ["COMPLIANCE", "SUPER_ADMIN"],
    permission: "admin:users:read_pii",
  });
  if (!auth.ok) return auth.response;
  try {
    const refDate = req.nextUrl.searchParams.get("referenceDate") || undefined;
    return NextResponse.json(previewRetentionPolicy(undefined, refDate));
  } catch (err) {
    return handleApiError(err);
  }
}
