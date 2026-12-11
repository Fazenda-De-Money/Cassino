import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuthenticatedPlayer } from "./auth-session";
import { forwardToPam, jsonPlayerError } from "./pam-proxy";

const FcWalletSchema = z.object({
  id: z.string().min(1),
  account_id: z.string().min(1),
  owner_id: z.string().min(1),
  currency: z.literal("FCRED").or(z.string().min(1)),
  available_balance: z.number().int(),
  reserved_balance: z.number().int(),
  posted_balance: z.number().int(),
  status: z.string().min(1),
  updated_at: z.string().min(1),
});

const WalletEnvelopeSchema = z.object({
  financialCore: z.object({
    status: z.enum(["CONNECTED", "DEGRADED", "UNAVAILABLE", "DISCONNECTED", "MISCONFIGURED"]),
    dataOrigin: z.string().min(1),
    wallet: FcWalletSchema.nullable(),
    walletProvisioned: z.boolean().optional(),
    detail: z.string().min(1),
    errorCode: z.string().nullable().optional(),
  }),
});

const EntryItemSchema = z.object({
  id: z.number().int(),
  entry_uid: z.string().min(1),
  transaction_id: z.string().min(1),
  transaction_type: z.string().min(1),
  reference_id: z.string(),
  description: z.string(),
  direction: z.enum(["DEBIT", "CREDIT"]),
  amount: z.number().int().nonnegative(),
  currency: z.string().min(1),
  balance_after: z.number().int(),
  created_at: z.string(),
});

const TransactionsEnvelopeSchema = z.object({
  financialCore: z.object({
    status: z.enum(["CONNECTED", "DEGRADED", "UNAVAILABLE", "DISCONNECTED", "MISCONFIGURED"]),
    dataOrigin: z.string().min(1),
    walletId: z.string().nullable(),
    walletProvisioned: z.boolean().optional(),
    items: z.array(EntryItemSchema),
    nextCursor: z.number().int().nullable(),
    hasMore: z.boolean(),
    detail: z.string().min(1),
    errorCode: z.string().nullable().optional(),
  }),
});

const RoundItemSchema = z.object({
  id: z.string().min(1),
  game_code: z.string().min(1),
  status: z.string().min(1),
  wager_credits: z.number().int(),
  payout_credits: z.number().int(),
  created_at: z.string().optional(),
  settled_at: z.string().optional(),
});

export function extractRequestedOwnerId(req: NextRequest): string | undefined {
  const sp = req.nextUrl.searchParams;
  return sp.get("userId") || sp.get("owner_id") || sp.get("ownerId") || undefined;
}

function sanitizeUpstreamWalletDetail(status: string, detail: string): { detail: string; correlationId?: string } {
  if (status === "CONNECTED" || status === "DEGRADED") {
    return { detail: "Saldo demonstrativo consultado com sucesso." };
  }
  const hasSensitiveInfraLeak =
    /FINANCIAL_CORE|TOKEN_SECRET|HS256|JWT|BFF|127\.0\.0\.1|localhost|:\d{2,5}|SQL|ECONN/i.test(detail);
  const correlationId = `wlt_${Date.now().toString(36)}`;
  if (hasSensitiveInfraLeak) {
    console.error(`[wallet-service:${correlationId}] status=${status} upstream_redacted=true`);
    return {
      detail: "Serviço de saldo temporariamente indisponível na homologação.",
      correlationId,
    };
  }
  return {
    detail: "Não foi possível consultar o saldo demonstrativo no momento.",
    correlationId,
  };
}

export async function getAuthenticatedPlayerWallet(req: NextRequest): Promise<NextResponse> {
  const requestedOwnerId = extractRequestedOwnerId(req);
  const auth = await requireAuthenticatedPlayer(req, { requestedOwnerId });
  if (!auth.ok) return auth.response;

  const pamRes = await forwardToPam(req, "/api/v1/pam/wallet", {
    method: "GET",
    requireSameOrigin: false,
  });
  if (!pamRes.ok) return pamRes.response;

  const parsed = WalletEnvelopeSchema.safeParse(pamRes.data);
  if (!parsed.success) {
    return jsonPlayerError(502, "UPSTREAM_INVALID_RESPONSE", "Resposta financeira do serviço inválida.");
  }

  const fc = parsed.data.financialCore;
  if (fc.wallet && fc.wallet.owner_id !== auth.actor.id) {
    return jsonPlayerError(403, "BOLA_DENIED", "Carteira retornada não pertence ao participante autenticado.");
  }

  const safeInfo = sanitizeUpstreamWalletDetail(fc.status, fc.detail);
  return NextResponse.json(
    {
      currency: "FCRED",
      actorId: auth.actor.id,
      status: fc.status,
      dataOrigin: fc.dataOrigin,
      walletProvisioned: fc.walletProvisioned ?? Boolean(fc.wallet),
      wallet: fc.wallet,
      detail: safeInfo.detail,
      correlationId: safeInfo.correlationId ?? null,
      errorCode: fc.status === "CONNECTED" || fc.status === "DEGRADED" ? null : "WALLET_UNAVAILABLE",
      checkedAt: new Date().toISOString(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function getAuthenticatedPlayerHistory(req: NextRequest): Promise<NextResponse> {
  const requestedOwnerId = extractRequestedOwnerId(req);
  const auth = await requireAuthenticatedPlayer(req, { requestedOwnerId });
  if (!auth.ok) return auth.response;

  const sp = req.nextUrl.searchParams;
  const rawCursor = Number(sp.get("cursor") || 0);
  const rawLimit = Number(sp.get("limit") || 20);
  const cursor = Number.isFinite(rawCursor) && rawCursor > 0 ? Math.trunc(rawCursor) : undefined;
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(50, Math.trunc(rawLimit)) : 20;
  const qs = new URLSearchParams({ limit: String(limit) });
  if (cursor) qs.set("cursor", String(cursor));

  const [txRes, roundsRes] = await Promise.all([
    forwardToPam(req, `/api/v1/pam/transactions?${qs.toString()}`, { method: "GET", requireSameOrigin: false }),
    forwardToPam(req, "/api/v1/pam/rounds", { method: "GET", requireSameOrigin: false }),
  ]);

  if (!txRes.ok) return txRes.response;
  const parsedTx = TransactionsEnvelopeSchema.safeParse(txRes.data);
  if (!parsedTx.success) {
    return jsonPlayerError(502, "UPSTREAM_INVALID_RESPONSE", "Contrato de extrato financeiro inválido.");
  }

  let rounds: Array<Omit<z.infer<typeof RoundItemSchema>, "created_at"> & { created_at: string }> = [];
  let roundsStatus: "AVAILABLE" | "UNAVAILABLE" = "UNAVAILABLE";
  if (roundsRes.ok) {
    const parsedRounds = z.object({ rounds: z.array(RoundItemSchema) }).safeParse(roundsRes.data);
    if (parsedRounds.success) {
      rounds = parsedRounds.data.rounds.map((r) => ({
        ...r,
        created_at: r.created_at ?? r.settled_at ?? "",
      }));
      roundsStatus = "AVAILABLE";
    }
  }

  return NextResponse.json(
    {
      currency: "FCRED",
      actorId: auth.actor.id,
      ledger: parsedTx.data.financialCore,
      roundsStatus,
      rounds,
      checkedAt: new Date().toISOString(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
