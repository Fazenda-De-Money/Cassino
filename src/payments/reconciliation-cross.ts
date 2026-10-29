import type { SqliteDatabase } from '../db/client.js';
import { toPlainRows } from '../db/client.js';
import type { RiskEngine } from '../risk/engine.js';
import { resolveFinancialCoreCurrency } from './credit-unit.js';
import {
  FinancialCoreError,
  FinancialCoreInvalidResponseError,
  type FinancialCoreClient,
  type FinancialCoreEntryHistoryPage,
  type FinancialCoreWallet
} from './financial-core/contracts.js';

export interface ReconciliationRunCache {
  walletByOwner: Map<string, FinancialCoreWallet | null>;
  entriesByWallet: Map<string, FinancialCoreEntryHistoryPage>;
}

export function createReconciliationRunCache(): ReconciliationRunCache {
  return {
    walletByOwner: new Map(),
    entriesByWallet: new Map()
  };
}
import type { PaymentOperationRecord, PaymentService } from './service.js';

export type CrossFindingType =
  | 'MISSED_WEBHOOK_AUTO_RECONCILED'
  | 'AMOUNT_MISMATCH'
  | 'STATE_DIVERGENCE'
  | 'MISSING_LEDGER_ENTRY'
  | 'ORPHAN_PROVIDER_OPERATION'
  | 'LEDGER_INVARIANT_VIOLATION'
  | 'FINANCIAL_CORE_TX_MISSING'
  | 'FINANCIAL_CORE_REVERSAL_MISSING'
  | 'FINANCIAL_CORE_OWNER_MISMATCH'
  | 'FINANCIAL_CORE_AMOUNT_MISMATCH'
  | 'FINANCIAL_CORE_UNAVAILABLE'
  | 'FINANCIAL_CORE_INVALID_RESPONSE'
  | 'PENDING_WEBHOOK_STALE'
  | 'DUPLICATE_REVERSAL_DETECTED';

export interface CrossFindingInput {
  operationId: string | null;
  provider: string | null;
  findingType: CrossFindingType;
  severity: 'INFO' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  resolved: boolean;
  details: Record<string, unknown>;
}

/**
 * Reconcilia operação confirmada/estornada contra o Financial Core (SSoT) e
 * verifica jobs/eventos de webhook pendentes. Nunca corrige saldos diretamente.
 */
export async function reconcileOperationWithFinancialCore(params: {
  db: SqliteDatabase;
  payments: PaymentService;
  risk: RiskEngine;
  client: FinancialCoreClient;
  op: PaymentOperationRecord;
  correlationId: string;
  runCache?: ReconciliationRunCache;
  addFinding: (f: CrossFindingInput) => void;
}): Promise<{ checked: boolean }> {
  const { op, client, addFinding, payments, risk, correlationId, runCache } = params;
  const fcCurrency = resolveFinancialCoreCurrency(op.currency, payments.financialCoreCurrency);

  const getCachedWallet = async (ownerId: string, currency: string): Promise<FinancialCoreWallet | null> => {
    const cacheKey = `${ownerId}:${currency}`;
    if (runCache?.walletByOwner.has(cacheKey)) {
      return runCache.walletByOwner.get(cacheKey) ?? null;
    }
    const wallet = await client.getWalletByOwner(ownerId, currency);
    runCache?.walletByOwner.set(cacheKey, wallet);
    return wallet;
  };

  const getCachedEntries = async (walletId: string): Promise<FinancialCoreEntryHistoryPage> => {
    if (runCache?.entriesByWallet.has(walletId)) {
      return runCache.entriesByWallet.get(walletId)!;
    }
    const page = await client.listWalletEntries(walletId, 200);
    runCache?.entriesByWallet.set(walletId, page);
    return page;
  };

  // Checa eventos/jobs de webhook potencialmente presos ou duplicados pendentes para esta operação
  const pendingJobs = toPlainRows<{ id: string; event_id: string; status: string }>(
    params.db
      .prepare(
        `SELECT j.id, j.event_id, j.status
         FROM webhook_jobs j
         JOIN webhook_events e ON e.event_id = j.event_id
         WHERE e.operation_id = ? AND j.status IN ('PENDING', 'PROCESSING', 'RETRYING', 'DEAD_LETTERED')`
      )
      .all(op.id)
  );
  if (pendingJobs.length > 0 && (op.state === 'CONFIRMED' || op.state === 'REVERSED')) {
    addFinding({
      operationId: op.id,
      provider: op.provider,
      findingType: 'PENDING_WEBHOOK_STALE',
      severity: 'MEDIUM',
      resolved: false,
      details: { state: op.state, pendingJobs }
    });
  }

  // Checa múltiplas reversões em webhook_events para mesma operação
  const reversalEvents = toPlainRows<{ event_id: string }>(
    params.db
      .prepare(
        `SELECT event_id FROM webhook_events
         WHERE operation_id = ? AND event_type = 'payment.reversed' AND status IN ('PROCESSED', 'DEAD_LETTERED')`
      )
      .all(op.id)
  );
  if (reversalEvents.length > 1) {
    risk.recordEvent({
      userId: op.userId,
      ruleCode: 'DUPLICATE_OPERATIONS',
      explanation: `Múltiplos eventos payment.reversed detectados na reconciliação para '${op.id}'.`,
      evidence: { operationId: op.id, count: reversalEvents.length }
    });
    addFinding({
      operationId: op.id,
      provider: op.provider,
      findingType: 'DUPLICATE_REVERSAL_DETECTED',
      severity: 'HIGH',
      resolved: false,
      details: { reversalEventIds: reversalEvents.map((r) => r.event_id) }
    });
  }

  if (op.state === 'CREATED' || op.state === 'PENDING' || op.state === 'PROCESSING') {
    try {
      const wallet = await getCachedWallet(op.userId, fcCurrency);
      if (wallet) {
        const entries = await getCachedEntries(wallet.id);
        const match = entries.items.find(
          (e) => e.reference_id === op.id && e.direction === 'CREDIT'
        );
        if (match) {
          if (match.amount !== op.expectedAmountMinor) {
            markOpNeedsReconciliation(
              payments,
              op,
              `Grant remoto no Financial Core diverge no valor (esperado=${op.expectedAmountMinor}, FC=${match.amount})`,
              correlationId
            );
            addFinding({
              operationId: op.id,
              provider: op.provider,
              findingType: 'FINANCIAL_CORE_AMOUNT_MISMATCH',
              severity: 'CRITICAL',
              resolved: false,
              details: { expected: op.expectedAmountMinor, actual: match.amount }
            });
            return { checked: true };
          }
          await payments.linkConfirmedFromFinancialCore({
            operationId: op.id,
            walletId: wallet.id,
            transactionId: match.transaction_id,
            reason: 'reconciliation_fc_grant_without_local_confirm',
            actor: 'reconciliation_engine',
            correlationId
          });
          addFinding({
            operationId: op.id,
            provider: op.provider,
            findingType: 'MISSED_WEBHOOK_AUTO_RECONCILED',
            severity: 'INFO',
            resolved: true,
            details: { source: 'financial_core', previousState: op.state, newState: 'CONFIRMED' }
          });
          return { checked: true };
        }
      }
    } catch (error) {
      if (error instanceof FinancialCoreInvalidResponseError) {
        markOpNeedsReconciliation(payments, op, error.message, correlationId);
        addFinding({
          operationId: op.id,
          provider: op.provider,
          findingType: 'FINANCIAL_CORE_INVALID_RESPONSE',
          severity: 'HIGH',
          resolved: false,
          details: { error: error.message }
        });
      } else if (error instanceof FinancialCoreError) {
        addFinding({
          operationId: op.id,
          provider: op.provider,
          findingType: 'FINANCIAL_CORE_UNAVAILABLE',
          severity: 'HIGH',
          resolved: false,
          details: { statusCode: error.statusCode, code: error.errorCode, message: error.message }
        });
      } else {
        throw error;
      }
      return { checked: true };
    }
    return { checked: false };
  }

  if (op.state !== 'CONFIRMED' && op.state !== 'REVERSED') {
    return { checked: false };
  }

  if (!op.financialCoreTxId) {
    markOpNeedsReconciliation(payments, op, 'Operação sem financial_core_tx_id rastreável', correlationId);
    addFinding({
      operationId: op.id,
      provider: op.provider,
      findingType: 'FINANCIAL_CORE_TX_MISSING',
      severity: 'CRITICAL',
      resolved: false,
      details: { state: op.state, reason: 'missing_local_fc_tx_id' }
    });
    return { checked: true };
  }

  try {
    const tx = await client.getTransaction(op.financialCoreTxId);
    if (!tx) {
      markOpNeedsReconciliation(
        payments,
        op,
        `Transação '${op.financialCoreTxId}' inexistente no Financial Core`,
        correlationId
      );
      addFinding({
        operationId: op.id,
        provider: op.provider,
        findingType: 'FINANCIAL_CORE_TX_MISSING',
        severity: 'CRITICAL',
        resolved: false,
        details: { financialCoreTxId: op.financialCoreTxId }
      });
      return { checked: true };
    }

    const creditEntry = tx.entries.find((e) => e.direction === 'CREDIT');
    if (!creditEntry || creditEntry.amount !== op.expectedAmountMinor) {
      markOpNeedsReconciliation(
        payments,
        op,
        `Divergência de valor no Financial Core (local=${op.expectedAmountMinor}, FC=${creditEntry?.amount ?? 'none'})`,
        correlationId
      );
      risk.recordEvent({
        userId: op.userId,
        ruleCode: 'RECORD_INCONSISTENCY',
        explanation: 'Valor no Financial Core diverge de payment_operations.',
        evidence: { operationId: op.id, local: op.expectedAmountMinor, fc: creditEntry?.amount ?? null }
      });
      addFinding({
        operationId: op.id,
        provider: op.provider,
        findingType: 'FINANCIAL_CORE_AMOUNT_MISMATCH',
        severity: 'CRITICAL',
        resolved: false,
        details: { expected: op.expectedAmountMinor, actual: creditEntry?.amount ?? null }
      });
      return { checked: true };
    }

    // Valida titularidade da carteira vinculada
    const wallet = await getCachedWallet(op.userId, fcCurrency);
    if (!wallet || wallet.id !== creditEntry.wallet_id || wallet.owner_id !== op.userId) {
      markOpNeedsReconciliation(
        payments,
        op,
        `Divergência de proprietário/carteira no Financial Core para '${op.id}'`,
        correlationId
      );
      risk.recordEvent({
        userId: op.userId,
        ruleCode: 'RECORD_INCONSISTENCY',
        explanation: 'Carteira ou proprietário do crédito no Financial Core diverge do titular local.',
        evidence: {
          operationId: op.id,
          expectedOwner: op.userId,
          txWalletId: creditEntry.wallet_id,
          ownerWalletId: wallet?.id ?? null
        }
      });
      addFinding({
        operationId: op.id,
        provider: op.provider,
        findingType: 'FINANCIAL_CORE_OWNER_MISMATCH',
        severity: 'CRITICAL',
        resolved: false,
        details: {
          expectedOwner: op.userId,
          txWalletId: creditEntry.wallet_id,
          resolvedWalletId: wallet?.id ?? null
        }
      });
      return { checked: true };
    }

    // Verifica reversão explícita (CREDIT_REVERSAL / REVERSAL)
    if (op.state === 'REVERSED') {
      if (!op.financialCoreReversalTxId) {
        markOpNeedsReconciliation(
          payments,
          op,
          `Operação REVERSED sem financial_core_reversal_tx_id`,
          correlationId
        );
        addFinding({
          operationId: op.id,
          provider: op.provider,
          findingType: 'FINANCIAL_CORE_REVERSAL_MISSING',
          severity: 'CRITICAL',
          resolved: false,
          details: { missing: 'CREDIT_REVERSAL', reason: 'missing_local_reversal_id' }
        });
        return { checked: true };
      }

      const revTx = await client.getTransaction(op.financialCoreReversalTxId);
      if (!revTx || revTx.reversed_transaction_id !== op.financialCoreTxId) {
        markOpNeedsReconciliation(
          payments,
          op,
          `Estorno '${op.financialCoreReversalTxId}' ausente ou não vinculado no Financial Core`,
          correlationId
        );
        addFinding({
          operationId: op.id,
          provider: op.provider,
          findingType: 'FINANCIAL_CORE_REVERSAL_MISSING',
          severity: 'CRITICAL',
          resolved: false,
          details: {
            missing: 'CREDIT_REVERSAL',
            reversalTxId: op.financialCoreReversalTxId,
            found: Boolean(revTx)
          }
        });
      }
    }

    return { checked: true };
  } catch (error) {
    if (error instanceof FinancialCoreInvalidResponseError) {
      markOpNeedsReconciliation(payments, op, error.message, correlationId);
      addFinding({
        operationId: op.id,
        provider: op.provider,
        findingType: 'FINANCIAL_CORE_INVALID_RESPONSE',
        severity: 'HIGH',
        resolved: false,
        details: { error: error.message }
      });
      return { checked: true };
    }
    if (error instanceof FinancialCoreError) {
      addFinding({
        operationId: op.id,
        provider: op.provider,
        findingType: 'FINANCIAL_CORE_UNAVAILABLE',
        severity: 'HIGH',
        resolved: false,
        details: { statusCode: error.statusCode, code: error.errorCode, message: error.message }
      });
      return { checked: true };
    }
    throw error;
  }
}

function markOpNeedsReconciliation(
  payments: PaymentService,
  op: PaymentOperationRecord,
  reason: string,
  correlationId: string
): void {
  if (op.state === 'RECONCILIATION_REQUIRED') return;
  payments.transitionState({
    operationId: op.id,
    toState: 'RECONCILIATION_REQUIRED',
    reason,
    actor: 'reconciliation_engine',
    correlationId
  });
}
