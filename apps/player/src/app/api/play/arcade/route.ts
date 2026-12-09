import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requirePlayerGameAccess } from "@/lib/server/auth-session";
import {
  ArcadeValidationError,
  cashoutMinesRound,
  pickMinesTile,
  spinJackpotRound,
  spinLunarRabbitRound,
  spinImperialTigerRound,
  spinObsidianBullRound,
  spinWheelRound,
  startMinesRound,
} from "@/lib/server/arcade-round-engine";

const ArcadeActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("mines_start"),
    stakeMinor: z.number().int().positive(),
    mineCount: z.number().int(),
  }),
  z.object({
    action: z.literal("mines_pick"),
    gameId: z.string().min(1),
    tileIndex: z.number().int(),
  }),
  z.object({
    action: z.literal("mines_cashout"),
    gameId: z.string().min(1),
  }),
  z.object({
    action: z.literal("crash_start"),
    stakeMinor: z.number().int().positive(),
  }),
  z.object({
    action: z.literal("crash_settle"),
  }).passthrough(),
  z.object({
    action: z.literal("wheel_spin"),
    stakeMinor: z.number().int().positive(),
    risk: z.enum(["CLASSIC", "GOLD", "TURBO"]),
  }),
  z.object({
    action: z.literal("jackpot_spin"),
    stakeMinor: z.number().int().positive(),
    chosenGroupId: z.string().min(1),
  }),
  z.object({
    action: z.literal("obsidian_bull_spin"),
    stakeMinor: z.number().int().positive(),
  }),
  z.object({
    action: z.literal("lunar_rabbit_spin"),
    stakeMinor: z.number().int().positive(),
  }),
  z.object({
    action: z.literal("imperial_tiger_spin"),
    stakeMinor: z.number().int().positive(),
  }),
]);

export async function POST(request: NextRequest) {
  const access = await requirePlayerGameAccess(request, { mutating: true });
  if (!access.ok) return access.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corpo JSON inválido." }, { status: 400 });
  }

  const parsed = ArcadeActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Parâmetros inválidos para a jogada.", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  try {
    const req = parsed.data;
    switch (req.action) {
      case "mines_start":
        return NextResponse.json(startMinesRound({ ...req, ownerId: access.actor.id }));
      case "mines_pick":
        return NextResponse.json(pickMinesTile({ ...req, ownerId: access.actor.id }));
      case "mines_cashout":
        return NextResponse.json(cashoutMinesRound({ ...req, ownerId: access.actor.id }));
      case "crash_start":
      case "crash_settle":
        return NextResponse.json(
          {
            error: "ARCADE_CRASH_ISOLATED",
            message: "Demonstração Crash isolada por revisão de segurança.",
          },
          { status: 410, headers: { "Cache-Control": "no-store" } },
        );
      case "wheel_spin":
        return NextResponse.json(spinWheelRound(req));
      case "jackpot_spin":
        return NextResponse.json(spinJackpotRound(req));
      case "obsidian_bull_spin":
        return NextResponse.json(spinObsidianBullRound(req));
      case "lunar_rabbit_spin":
        return NextResponse.json(spinLunarRabbitRound(req));
      case "imperial_tiger_spin":
        return NextResponse.json(spinImperialTigerRound(req));
    }
  } catch (err) {
    if (err instanceof ArcadeValidationError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Erro interno no servidor de jogos." }, { status: 500 });
  }
}
