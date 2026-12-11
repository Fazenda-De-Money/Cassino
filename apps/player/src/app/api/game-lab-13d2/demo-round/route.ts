import { NextRequest, NextResponse } from "next/server";
import { requirePlayerGameAccess } from "@/lib/server/auth-session";
import { FixtureProvider } from "@/lib/game-lab-13d2/fixture-provider";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const access = await requirePlayerGameAccess(request, { mutating: true });
  if (!access.ok) return access.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Payload JSON inválido." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return NextResponse.json(
      { error: "Corpo da requisição deve ser um objeto." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const record = body as Record<string, unknown>;
  const demo = typeof record.demo === "string" ? record.demo : "";
  const scenarioIndex = typeof record.scenario_index === "number" ? record.scenario_index : 0;
  const currentCreditsMinor =
    typeof record.current_credits_minor === "number" ? record.current_credits_minor : -1;

  try {
    const result = FixtureProvider.resolveRound(demo, scenarioIndex, currentCreditsMinor);
    return NextResponse.json(result, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Parâmetros inválidos." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }
}
