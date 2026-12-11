import type { NextRequest } from "next/server";
import { forwardToPam } from "@/lib/server/pam-proxy";
import { registerGuardError, registerRateLimited } from "@/lib/server/register-guard";

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (body === null) {
    return Response.json({ error: { code: "BODY_INVALIDO", message: "JSON inválido." } }, { status: 400 });
  }
  const guard = registerGuardError(body);
  if (guard) {
    return Response.json({ error: { code: "REGISTER_GUARD", message: guard } }, { status: 400 });
  }
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "sem-ip";
  if (registerRateLimited(ip)) {
    return Response.json(
      { error: { code: "REGISTER_RATE_LIMIT", message: "Muitos cadastros vindos deste endereço; tente mais tarde." } },
      { status: 429 },
    );
  }
  const pam = { ...body };
  delete pam.website;
  delete pam.elapsedMs;
  delete pam.notRobot;
  return (
    await forwardToPam(req, "/api/v1/auth/register", { method: "POST", bodyText: JSON.stringify(pam) })
  ).response;
}