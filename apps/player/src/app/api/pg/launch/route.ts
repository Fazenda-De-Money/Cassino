import type { NextRequest } from "next/server";

/**
 * Rota desativada permanentemente em contenção de segurança (MISSION SECURITY-01).
 * O serviço `services/pgsoft-h5` está em quarentena por achados críticos de
 * integridade matemática, SQL Injection, credenciais e supply chain.
 */
export async function POST(_req: NextRequest) {
  return Response.json(
    {
      error: "PGSOFT_SERVICE_QUARANTINED",
      message: "Integração PG Soft desativada em homologação por contenção de segurança.",
    },
    { status: 410, headers: { "Cache-Control": "no-store" } },
  );
}
