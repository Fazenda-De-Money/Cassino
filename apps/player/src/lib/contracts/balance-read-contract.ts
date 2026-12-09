import { z } from "zod";

export const BalanceReadSourceSchema = z.enum([
  "FINANCIAL_CORE_PG",
  "PAM_SQLITE_VIRTUAL_VCR",
  "STAKE_RGS_MEMORY_EPHEMERAL",
  "DEMO_CLIENT_UNTRUSTED",
]);

export type BalanceReadSource = z.infer<typeof BalanceReadSourceSchema>;

export const BalanceReadStateSchema = z.enum(["OK", "LOADING", "UNAVAILABLE", "ERROR"]);

export const CanonicalBalanceReadSchema = z.object({
  state: BalanceReadStateSchema,
  source: BalanceReadSourceSchema,
  authoritative: z.boolean(),
  syntheticOnly: z.literal(true),
  realMoneyActive: z.literal(false),
  currency: z.enum(["FCRED", "VCR"]),
  ownerId: z.string().min(1).max(128).nullable(),
  availableMinor: z.number().int().min(0).nullable(),
  reservedMinor: z.number().int().min(0).nullable(),
  errorCode: z.string().min(1).max(64).nullable().optional(),
  checkedAt: z.string().min(1).max(64),
});

export type CanonicalBalanceRead = z.infer<typeof CanonicalBalanceReadSchema>;

/** Impede que dados locais do navegador (sessionStorage /demos/*) sejam promovidos a saldo contábil autoritativo. */
export function assertAuthoritativeBalanceSource(payload: CanonicalBalanceRead): void {
  if (payload.source === "DEMO_CLIENT_UNTRUSTED") {
    throw new Error("BALANCE_SOURCE_CLIENT_UNTRUSTED_FORBIDDEN");
  }
  if (payload.source !== "FINANCIAL_CORE_PG" || !payload.authoritative) {
    throw new Error("BALANCE_SOURCE_NOT_AUTHORITATIVE");
  }
}

export function assertBalanceOwner(payload: CanonicalBalanceRead, actorId: string): void {
  const expected = actorId.trim();
  if (!expected || !payload.ownerId || payload.ownerId !== expected) {
    throw new Error("BALANCE_OWNER_MISMATCH");
  }
}
