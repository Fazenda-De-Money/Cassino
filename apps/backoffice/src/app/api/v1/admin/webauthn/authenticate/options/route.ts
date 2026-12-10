import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/http";
import { authorizeRequest } from "@/lib/security/guard";
import { createAdminAuthenticationOptions, resolveAdminWebAuthnRp } from "@/lib/services/auth/webauthn-service";

export async function POST(req: NextRequest) {
  const auth = authorizeRequest(req, { requireAdmin: true });
  if (!auth.ok) return auth.response;
  try {
    const { origin, rpId } = resolveAdminWebAuthnRp(req.headers.get("origin"), req.headers.get("host"));
    return NextResponse.json({ options: createAdminAuthenticationOptions(auth.actor, origin, rpId) });
  } catch (err) {
    return handleApiError(err);
  }
}
