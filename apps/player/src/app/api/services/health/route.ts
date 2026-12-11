import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedPlayer } from "@/lib/server/auth-session";
import { probeFivePortTopology } from "@/lib/server/services-health";

export async function GET(req: NextRequest) {
  const services = await probeFivePortTopology();
  const allowFull =
    process.env.NODE_ENV !== "production" ||
    process.env.PLAYER_ALLOW_PUBLIC_DIAGNOSTICS === "true" ||
    (await requireAuthenticatedPlayer(req)).ok;

  const payload = allowFull
    ? services
    : services.map((svc) => ({
        id: svc.id,
        label: svc.label,
        endpoint: "internal",
        status: svc.status,
        latencyMs: null,
        detail:
          svc.status === "ONLINE"
            ? "Serviço operacional no ambiente privado."
            : "Diagnóstico detalhado restrito a sessão autenticada.",
        checkedAt: svc.checkedAt,
      }));

  return NextResponse.json(
    {
      checkedAt: new Date().toISOString(),
      diagnosticsRedacted: !allowFull,
      services: payload,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
