import { NextRequest, NextResponse } from "next/server";
import { authorizeRequest } from "@/lib/security/guard";
import { listAdminWebAuthnCredentials } from "@/lib/services/auth/webauthn-service";

export async function GET(req: NextRequest) {
  const auth = authorizeRequest(req, { requireAdmin: true });
  if (!auth.ok) return auth.response;
  return NextResponse.json({
    credentials: listAdminWebAuthnCredentials(auth.actor.id),
    totpPreserved: true,
    operationalLocal: true,
    networkZeroTrustPending: true,
    pocOnly: false,
  });
}
