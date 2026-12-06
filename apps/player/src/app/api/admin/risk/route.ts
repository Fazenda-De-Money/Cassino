import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getAdminRiskSnapshot,
  resetAdminRiskStats,
  updateGameRiskConfig,
  verifyAdminPin,
} from "@/lib/server/admin-risk-store";

const MODEL_ENUM = z.enum([
  "roulette_eu",
  "slots_3x1",
  "dice",
  "coinflip",
  "plinko",
  "limbo",
  "mines",
  "crash",
  "wheel",
  "jackpot",
]);

const PatchConfigSchema = z.object({
  modelId: MODEL_ENUM,
  enabled: z.boolean().optional(),
  minStakeMinor: z.number().int().nonnegative().optional(),
  maxStakeMinor: z.number().int().nonnegative().optional(),
  maxPayoutCapMinor: z.number().int().nonnegative().optional(),
  maxHouseLossMinor: z.number().int().nonnegative().optional(),
});

const PostActionSchema = z.object({
  action: z.literal("reset_stats"),
  modelId: MODEL_ENUM.optional(),
});

export async function GET() {
  return NextResponse.json({
    ...getAdminRiskSnapshot(),
    defaultLocalPinHint: process.env.CORE_ZERO_ADMIN_PIN ? null : "COREZERO-ADMIN",
  });
}

export async function PATCH(request: Request) {
  if (!verifyAdminPin(request.headers.get("x-admin-pin"))) {
    return NextResponse.json({ error: "PIN administrativo inválido." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corpo JSON inválido." }, { status: 400 });
  }

  const parsed = PatchConfigSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Configuração inválida.", issues: parsed.error.flatten() }, { status: 400 });
  }

  const { modelId, ...patch } = parsed.data;
  return NextResponse.json(updateGameRiskConfig(modelId, patch));
}

export async function POST(request: Request) {
  if (!verifyAdminPin(request.headers.get("x-admin-pin"))) {
    return NextResponse.json({ error: "PIN administrativo inválido." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corpo JSON inválido." }, { status: 400 });
  }

  const parsed = PostActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Ação inválida.", issues: parsed.error.flatten() }, { status: 400 });
  }

  return NextResponse.json(resetAdminRiskStats(parsed.data.modelId));
}
