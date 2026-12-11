import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { evaluateRiskBeforeRound, recordCompletedRound } from "@/lib/server/admin-risk-store";
import { requirePlayerGameAccess } from "@/lib/server/auth-session";
import { LiveRoundValidationError, playLiveRound } from "@/lib/server/live-round-engine";

const PlayRoundRequestSchema = z.object({
  modelId: z.enum(["roulette_eu", "slots_3x1", "dice", "coinflip", "plinko", "limbo"]),
  mode: z.string().min(1).max(32),
  stakeMinor: z.number().int().positive(),
  target: z.number().int().optional(),
  choice: z.enum(["CARA", "COROA"]).optional(),
});

export async function POST(request: NextRequest) {
  const access = await requirePlayerGameAccess(request, { mutating: true });
  if (!access.ok) return access.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corpo JSON inválido." }, { status: 400 });
  }

  const parsed = PlayRoundRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Parâmetros de rodada inválidos.", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const riskDecision = evaluateRiskBeforeRound(parsed.data);
  if (!riskDecision.allowed) {
    return NextResponse.json(
      { error: riskDecision.reason, riskBlocked: true },
      { status: riskDecision.status },
    );
  }

  try {
    const book = playLiveRound(parsed.data);
    recordCompletedRound(book);
    return NextResponse.json({ book }, { status: 200 });
  } catch (err) {
    if (err instanceof LiveRoundValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return NextResponse.json({ error: "Falha interna ao sortear rodada experimental." }, { status: 500 });
  }
}
