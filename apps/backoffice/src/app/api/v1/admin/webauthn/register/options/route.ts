import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/http";
import { authorizeRequest, getClientIpHash } from "@/lib/security/guard";
import { createAdminRegistrationOptions, resolveAdminWebAuthnRp } from "@/lib/services/auth/webauthn-service";

export async function POST(req: NextRequest) {
  const auth = authorizeRequest(req, { requireAdmin: true });
  if (!auth.ok) return auth.response;
  try {
    const { origin, rpId } = resolveAdminWebAuthnRp(req.headers.get("origin"), req.headers.get("host"));
    const options = createAdminRegistrationOptions(auth.actor, origin, rpId, getClientIpHash(req));
    return NextResponse.json({ options });
  } catch (err) {
    return handleApiError(err);
  }
}
