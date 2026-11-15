import { z } from "zod";

export const DataOriginSchema = z.enum([
  "LIVE_FINANCIAL_CORE",
  "SIMULATED_PAM_LOCAL",
  "HYBRID_PAM_PLUS_FINANCIAL_CORE",
  "UNAVAILABLE",
  "DISCONNECTED",
  "MISCONFIGURED",
]);
export type DataOrigin = z.infer<typeof DataOriginSchema>;

export const ServiceConnectionStatusSchema = z.enum([
  "CONNECTED",
  "DEGRADED",
  "UNAVAILABLE",
  "DISCONNECTED",
  "MISCONFIGURED",
]);
export type ServiceConnectionStatus = z.infer<typeof ServiceConnectionStatusSchema>;

export const ServiceHealthStatusSchema = z.enum([
  "ONLINE",
  "OFFLINE",
  "DEGRADED",
  "UNAVAILABLE",
  "NOT_CONFIGURED",
]);
export type ServiceHealthStatus = z.infer<typeof ServiceHealthStatusSchema>;

export const AuthCompatibilityModeSchema = z.enum([
  "HS256_JWT",
  "API_KEY_FALLBACK",
  "NOT_CONFIGURED",
]);
export type AuthCompatibilityMode = z.infer<typeof AuthCompatibilityModeSchema>;

export interface LocalServiceProbe {
  id:
    | "pam_sqlite"
    | "financial_core_http"
    | "player_frontend_http"
    | "game_engine_local"
    | "game_engine_http"
    | "payment_simulator_http";
  label: string;
  endpoint: string;
  status: ServiceConnectionStatus | ServiceHealthStatus;
  latencyMs: number | null;
  detail: string;
  dataOrigin: DataOrigin;
  authMode?: AuthCompatibilityMode;
  dependencies?: {
    postgres?: string;
    redis?: string;
  };
  checkedAt: string;
}

const nullableArray = <T extends z.ZodTypeAny>(schema: T) =>
  z
    .array(schema)
    .nullable()
    .optional()
    .transform((value) => value ?? []);

export const FinancialCoreHealthSchema = z.object({
  status: z.string().min(1),
});

export const FinancialCoreReadySchema = z.object({
  status: z.string().min(1),
  postgres: z.string().optional(),
  redis: z.string().optional(),
});
export type FinancialCoreReady = z.infer<typeof FinancialCoreReadySchema>;

export const FinancialCoreWalletSchema = z.object({
  id: z.string().uuid(),
  account_id: z.string().uuid(),
  owner_id: z.string().min(1),
  owner_type: z.enum(["PLAYER", "SYSTEM"]).or(z.string().min(1)),
  currency: z.string().min(1),
  available_balance: z.number().int(),
  reserved_balance: z.number().int(),
  posted_balance: z.number().int(),
  version: z.number().int(),
  status: z.string().min(1),
  created_at: z.string(),
  updated_at: z.string(),
});
export type FinancialCoreWallet = z.infer<typeof FinancialCoreWalletSchema>;

export const FinancialCoreWalletHistoryItemSchema = z.object({
  id: z.number().int(),
  entry_uid: z.string().uuid(),
  transaction_id: z.string().uuid(),
  transaction_type: z.string().min(1),
  reference_id: z.string(),
  description: z.string(),
  direction: z.enum(["DEBIT", "CREDIT"]),
  amount: z.number().int().nonnegative(),
  currency: z.string().min(1),
  balance_after: z.number().int(),
  created_at: z.string(),
});
export type FinancialCoreWalletHistoryItem = z.infer<
  typeof FinancialCoreWalletHistoryItemSchema
>;

export const FinancialCoreEntryHistoryPageSchema = z.object({
  items: nullableArray(FinancialCoreWalletHistoryItemSchema),
  next_cursor: z.number().int().nullable().optional(),
  has_more: z.boolean(),
});
export type FinancialCoreEntryHistoryPage = z.infer<
  typeof FinancialCoreEntryHistoryPageSchema
>;

export const FinancialCoreEntrySchema = z.object({
  id: z.number().int(),
  entry_uid: z.string().uuid(),
  transaction_id: z.string().uuid(),
  account_id: z.string().uuid(),
  wallet_id: z.string().uuid(),
  direction: z.enum(["DEBIT", "CREDIT"]),
  amount: z.number().int().nonnegative(),
  currency: z.string().min(1),
  balance_after: z.number().int(),
  created_at: z.string(),
});

export const FinancialCoreTransactionSchema = z.object({
  id: z.string().uuid(),
  transaction_type: z.string().min(1),
  reference_id: z.string(),
  idempotency_key: z.string(),
  reversed_transaction_id: z.string().uuid().nullable().optional(),
  description: z.string(),
  metadata: z.unknown().optional(),
  created_at: z.string(),
  entries: nullableArray(FinancialCoreEntrySchema),
});
export type FinancialCoreTransaction = z.infer<typeof FinancialCoreTransactionSchema>;

export const FinancialCoreReservationSchema = z.object({
  id: z.string().uuid(),
  source_wallet_id: z.string().uuid(),
  destination_wallet_id: z.string().uuid(),
  amount: z.number().int().nonnegative(),
  captured_amount: z.number().int().nonnegative(),
  currency: z.string().min(1),
  status: z.string().min(1),
  reference_id: z.string(),
  idempotency_key: z.string(),
  ledger_transaction_id: z.string().uuid().nullable().optional(),
  expires_at: z.string(),
  resolved_at: z.string().nullable().optional(),
  metadata: z.unknown().optional(),
  created_at: z.string(),
  updated_at: z.string(),
});
export type FinancialCoreReservation = z.infer<typeof FinancialCoreReservationSchema>;

export const FinancialCoreDiscrepancySchema = z.object({
  kind: z.string(),
  entity_type: z.string(),
  entity_id: z.string(),
  expected: z.number().int(),
  actual: z.number().int(),
  detail: z.string(),
});

export const FinancialCoreReconciliationReportSchema = z.object({
  id: z.string().uuid(),
  status: z.string().min(1),
  wallets_checked: z.number().int(),
  transactions_checked: z.number().int(),
  reservations_checked: z.number().int(),
  total_debits: z.number().int(),
  total_credits: z.number().int(),
  discrepancy_count: z.number().int(),
  discrepancies: nullableArray(FinancialCoreDiscrepancySchema),
  duration_ms: z.number().int(),
  started_at: z.string(),
  finished_at: z.string().nullable().optional(),
});
export type FinancialCoreReconciliationReport = z.infer<
  typeof FinancialCoreReconciliationReportSchema
>;

export const FinancialCoreReconciliationListSchema = z.object({
  items: nullableArray(FinancialCoreReconciliationReportSchema),
});

export const FinancialCoreErrorSchema = z.object({
  code: z.string().optional(),
  error: z
    .union([
      z.string(),
      z.object({
        code: z.string().optional(),
        message: z.string().optional(),
      }),
    ])
    .optional(),
  status: z.string().optional(),
  postgres: z.string().optional(),
  redis: z.string().optional(),
});
