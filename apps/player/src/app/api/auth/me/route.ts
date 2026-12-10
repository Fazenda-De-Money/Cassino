import type { NextRequest } from "next/server";
import { clearPlayerSessionCookies, forwardToPam, jsonPlayerError } from "@/lib/server/pam-proxy";

export async function GET(req: NextRequest) {
  const result = await forwardToPam(req, "/api/v1/auth/me", { method: "GET" });
  if (!result.ok) return result.response;

  const actorRole = (result.data as { actor?: { role?: string } } | null)?.actor?.role;
  if (actorRole && actorRole !== "PLAYER") {
    const denied = jsonPlayerError(
      403,
      "ADMIN_ROLE_FORBIDDEN_IN_PLAYER",
      "Contas administrativas devem acessar exclusivamente o painel administrativo.",
    );
    clearPlayerSessionCookies(denied, req);
    denied.headers.set("Cache-Control", "no-store");
    return denied;
  }
  result.response.headers.set("Cache-Control", "no-store");
  return result.response;
}
