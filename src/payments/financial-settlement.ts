import { createHash } from 'node:crypto';
import { resolveFinancialCoreCurrency } from './credit-unit.js';
import {
  FinancialCoreError,
  type FinancialCoreClient,
  type FinancialCoreTransaction
} from './financial-core/contracts.js';

export interface SettleablePaymentOp {
  id: string;
  userId: string;
  provider: string;
  providerTxId: string;
  expectedAmountMinor: number;
  currency: 'FCT';
  financialCoreWalletId: string | null;
  financialCoreTxId: string | null;
  financialCoreReversalTxId: string | null;
}

export class FinancialCoreSettlementMismatchError extends Error {
  readonly code = 'FINANCIAL_CORE_IDENTITY_MISMATCH';
  constructor(message: string) {
    super(message);
    this.name = 'FinancialCoreSettlementMismatchError';
  }
}

export function computeIntentPayloadSha256(params: {
  userId: string;
  provider: string;
  amountMinor: number;
  currency: string;
  simulationMode?: string;
}): string {
  const canonical = JSON.stringify({
    userId: params.userId,
    provider: params.provider,
    amountMinor: params.amountMinor,
    currency: params.currency,
    simulationMode: params.simulationMode ?? null
  });
  return createHash('sha256').update(canonical, 'utf8').digest('hex');
}

export async function settleGrantWithFinancialCore(
  client: FinancialCoreClient,
  op: SettleablePaymentOp,
  configuredCurrency = 'FCRED'
): Promise<{ walletId: string; transactionId: string; replayed: boolean }> {
  const fcCurrency = resolveFinancialCoreCurrency(op.currency, configuredCurrency);
  const wallet = await client.getOrCreatePlayerWallet({
    ownerId: op.userId,
    currency: fcCurrency,
    idempotencyKey: `t04:wallet:${op.userId}:${fcCurrency}`
  });

  if (wallet.owner_id !== op.userId) {
    throw new FinancialCoreSettlementMismatchError(
      `Carteira retornada '${wallet.id}' pertence a '${wallet.owner_id}', esperado '${op.userId}'`
    );
  }

  const grantRes = await client.grantCredits({
    walletId: wallet.id,
    amount: op.expectedAmountMinor,
    referenceId: op.id,
    idempotencyKey: `t04:grant:${op.id}`,
    description: `CORE_ZERO T4 simulated payment (${op.provider})`,
    metadata: {
      operationId: op.id,
      provider: op.provider,
      providerTxId: op.providerTxId,
      originalCurrency: op.currency
    }
  });

  assertGrantTransactionMatches(grantRes.data, op, wallet.id, fcCurrency);
  return {
    walletId: wallet.id,
    transactionId: grantRes.data.id,
    replayed: grantRes.idempotentReplay
  };
}

export async function verifyConfirmedWithFinancialCore(
  client: FinancialCoreClient,
  op: SettleablePaymentOp,
  configuredCurrency = 'FCRED'
): Promise<{ walletId: string; transactionId: string }> {
  if (!op.financialCoreTxId) {
    throw new FinancialCoreSettlementMismatchError(
      `Operação '${op.id}' marcada como CONFIRMED sem financial_core_tx_id rastreável`
    );
  }
  const tx = await client.getTransaction(op.financialCoreTxId);
  if (!tx) {
    throw new FinancialCoreSettlementMismatchError(
      `Transação '${op.financialCoreTxId}' ausente no Financial Core para operação '${op.id}'`
    );
  }
  const fcCurrency = resolveFinancialCoreCurrency(op.currency, configuredCurrency);
  const wallet = await client.getWalletByOwner(op.userId, fcCurrency);
  if (!wallet) {
    throw new FinancialCoreSettlementMismatchError(
      `Carteira '${fcCurrency}' do usuário '${op.userId}' ausente no Financial Core`
    );
  }
  if (op.financialCoreWalletId && op.financialCoreWalletId !== wallet.id) {
    throw new FinancialCoreSettlementMismatchError(
      `Divergência de carteira em '${op.id}': local=${op.financialCoreWalletId}, remoto=${wallet.id}`
    );
  }
  assertGrantTransactionMatches(tx, op, wallet.id, fcCurrency);
  return { walletId: wallet.id, transactionId: tx.id };
}

export async function settleReversalWithFinancialCore(
  client: FinancialCoreClient,
  op: SettleablePaymentOp
): Promise<{
  reversalTxId: string | null;
  insufficientFunds: boolean;
  replayed: boolean;
}> {
  if (!op.financialCoreTxId) {
    throw new FinancialCoreSettlementMismatchError(
      `Impossível estornar operação '${op.id}' sem financial_core_tx_id`
    );
  }

  try {
    const revRes = await client.reverseTransaction({
      transactionId: op.financialCoreTxId,
      idempotencyKey: `t04:reverse:${op.id}`,
      reason: `payment_reversal:${op.id}`,
      metadata: { operationId: op.id, provider: op.provider }
    });
    return {
      reversalTxId: revRes.data.id,
      insufficientFunds: false,
      replayed: revRes.idempotentReplay
    };
  } catch (error) {
    if (error instanceof FinancialCoreError) {
      if (error.statusCode === 422 || error.errorCode === 'insufficient_funds') {
        return { reversalTxId: null, insufficientFunds: true, replayed: false };
      }
    }
    throw error;
  }
}

function assertGrantTransactionMatches(
  tx: FinancialCoreTransaction,
  op: SettleablePaymentOp,
  expectedWalletId: string,
  expectedCurrency: string
): void {
  if (tx.reference_id !== op.id) {
    throw new FinancialCoreSettlementMismatchError(
      `reference_id da transação '${tx.id}' diverge (${tx.reference_id} != ${op.id})`
    );
  }
  const creditEntry = tx.entries.find(
    (e) => e.wallet_id === expectedWalletId && e.direction === 'CREDIT'
  );
  if (!creditEntry) {
    throw new FinancialCoreSettlementMismatchError(
      `Transação '${tx.id}' não possui lançamento CREDIT na carteira '${expectedWalletId}'`
    );
  }
  if (creditEntry.amount !== op.expectedAmountMinor || creditEntry.currency !== expectedCurrency) {
    throw new FinancialCoreSettlementMismatchError(
      `Valor/moeda da transação '${tx.id}' diverge: obtido=${creditEntry.amount} ${creditEntry.currency}, esperado=${op.expectedAmountMinor} ${expectedCurrency}`
    );
  }
}
