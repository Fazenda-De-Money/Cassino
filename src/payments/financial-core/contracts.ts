import { z } from 'zod';

// Alinhado ao OpenAPI 3.1.0 de ../core-zero-financial-core/api/openapi.yaml
// e às respostas reais de internal/api/server.go (Terminal 1).

export const FinancialCoreHealthzSchema = z.object({
  status: z.string().min(1)
});

export const FinancialCoreReadyzSchema = z.object({
  status: z.string().min(1),
  postgres: z.string().optional(),
  redis: z.string().optional()
});
export type FinancialCoreReadyz = z.infer<typeof FinancialCoreReadyzSchema>;

export const FinancialCoreWalletSchema = z.object({
  id: z.string().uuid(),
  account_id: z.string().uuid(),
  owner_id: z.string().min(1),
  owner_type: z.enum(['PLAYER', 'SYSTEM']).or(z.string().min(1)),
  currency: z.string().min(1),
  available_balance: z.number().int(),
  reserved_balance: z.number().int(),
  posted_balance: z.number().int(),
  version: z.number().int(),
  status: z.string().min(1),
  created_at: z.string(),
  updated_at: z.string()
});
export type FinancialCoreWallet = z.infer<typeof FinancialCoreWalletSchema>;

export const FinancialCoreEntrySchema = z.object({
  id: z.number().int(),
  entry_uid: z.string().uuid(),
  transaction_id: z.string().uuid(),
  account_id: z.string().uuid(),
  wallet_id: z.string().uuid(),
  direction: z.enum(['DEBIT', 'CREDIT']),
  amount: z.number().int().nonnegative(),
  currency: z.string().min(1),
  balance_after: z.number().int(),
  created_at: z.string()
});
export type FinancialCoreEntry = z.infer<typeof FinancialCoreEntrySchema>;

export const FinancialCoreTransactionSchema = z.object({
  id: z.string().uuid(),
  transaction_type: z.string().min(1),
  reference_id: z.string(),
  idempotency_key: z.string(),
  reversed_transaction_id: z.string().uuid().nullable().optional(),
  description: z.string().optional().default(''),
  metadata: z.unknown().optional(),
  created_at: z.string(),
  entries: z
    .array(FinancialCoreEntrySchema)
    .nullable()
    .optional()
    .transform((v) => v ?? [])
});
export type FinancialCoreTransaction = z.infer<typeof FinancialCoreTransactionSchema>;

export const FinancialCoreEntryHistoryItemSchema = z.object({
  id: z.number().int(),
  entry_uid: z.string().uuid(),
  transaction_id: z.string().uuid(),
  transaction_type: z.string().optional(),
  reference_id: z.string().optional(),
  description: z.string().optional(),
  direction: z.enum(['DEBIT', 'CREDIT']),
  amount: z.number().int().nonnegative(),
  currency: z.string().min(1),
  balance_after: z.number().int(),
  created_at: z.string()
});

export const FinancialCoreEntryHistoryPageSchema = z.object({
  items: z
    .array(FinancialCoreEntryHistoryItemSchema)
    .nullable()
    .optional()
    .transform((v) => v ?? []),
  next_cursor: z.number().int().nullable().optional(),
  has_more: z.boolean()
});
export type FinancialCoreEntryHistoryPage = z.infer<typeof FinancialCoreEntryHistoryPageSchema>;

export const FinancialCoreReconciliationReportSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(['PASSED', 'FAILED']).or(z.string().min(1)),
  wallets_checked: z.number().int(),
  transactions_checked: z.number().int(),
  reservations_checked: z.number().int(),
  total_debits: z.number().int(),
  total_credits: z.number().int(),
  discrepancy_count: z.number().int(),
  duration_ms: z.number().int()
});
export type FinancialCoreReconciliationReport = z.infer<
  typeof FinancialCoreReconciliationReportSchema
>;

export const FinancialCoreReconciliationListSchema = z.union([
  z.object({
    items: z
      .array(FinancialCoreReconciliationReportSchema)
      .nullable()
      .optional()
      .transform((v) => v ?? [])
  }),
  z.array(FinancialCoreReconciliationReportSchema).transform((items) => ({ items }))
]);

export const FinancialCoreErrorResponseSchema = z.object({
  code: z.string().optional(),
  error: z
    .union([
      z.string(),
      z.object({
        code: z.string().optional(),
        message: z.string().optional()
      })
    ])
    .optional()
});

export interface FinancialCoreCallResult<T> {
  data: T;
  idempotentReplay: boolean;
}

export class FinancialCoreError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly errorCode: string,
    message: string,
    public readonly retryable: boolean
  ) {
    super(message);
    this.name = 'FinancialCoreError';
  }
}

export class FinancialCoreInvalidResponseError extends FinancialCoreError {
  constructor(message: string) {
    super(502, 'FINANCIAL_CORE_INVALID_RESPONSE', message, false);
    this.name = 'FinancialCoreInvalidResponseError';
  }
}

export interface FinancialCoreClient {
  probeReadiness(): Promise<{
    reachable: boolean;
    ready: boolean;
    postgres?: string;
    redis?: string;
    detail?: string;
  }>;
  getWalletByOwner(ownerId: string, currency?: string): Promise<FinancialCoreWallet | null>;
  createWallet(params: {
    ownerId: string;
    currency?: string;
    idempotencyKey: string;
    metadata?: Record<string, unknown>;
  }): Promise<FinancialCoreCallResult<FinancialCoreWallet>>;
  getOrCreatePlayerWallet(params: {
    ownerId: string;
    currency?: string;
    idempotencyKey: string;
  }): Promise<FinancialCoreWallet>;
  grantCredits(params: {
    walletId: string;
    amount: number;
    referenceId: string;
    idempotencyKey: string;
    description?: string;
    metadata?: Record<string, unknown>;
  }): Promise<FinancialCoreCallResult<FinancialCoreTransaction>>;
  reverseTransaction(params: {
    transactionId: string;
    idempotencyKey: string;
    reason?: string;
    metadata?: Record<string, unknown>;
  }): Promise<FinancialCoreCallResult<FinancialCoreTransaction>>;
  getTransaction(transactionId: string): Promise<FinancialCoreTransaction | null>;
  listWalletEntries(walletId: string, limit?: number): Promise<FinancialCoreEntryHistoryPage>;
  listReconciliations(): Promise<FinancialCoreReconciliationReport[]>;
}
