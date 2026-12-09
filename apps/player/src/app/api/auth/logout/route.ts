import type { NextRequest } from "next/server";
import { clearPlayerSessionCookies, forwardToPam } from "@/lib/server/pam-proxy";

export async function POST(req: NextRequest) {
  const result = await forwardToPam(req, "/api/v1/auth/logout", { method: "POST" });
  // 403 = CSRF/Origin recusados: a sessão segue viva no PAM, então não apagamos cookies (evita logout forçado cross-site).
  if (result.response.status !== 403) clearPlayerSessionCookies(result.response, req);
  return result.response;
}
