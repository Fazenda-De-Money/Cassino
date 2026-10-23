import { createHash, randomUUID } from 'node:crypto';
import type {
  FinancialCoreTransaction,
  FinancialCoreWallet
} from '../../src/payments/financial-core/contracts.js';

/**
 * TEST_ONLY_FINANCIAL_CORE_MOCK
 *
 * Estado em memória do servidor mock OpenAPI do Financial Core para testes locais.
 */
export interface MockFinancialCoreFaultState {
  readyPostgresDown: boolean;
  failNextGrantAfterCommit: boolean;
  failNextReverseAfterCommit: boolean;
  nextStatusOverride: { pathPrefix: string; status: number; code: string; error: string } | null;
  corruptNextResponse: boolean;
  delayNextMs: number;
}

interface StoredEntry {
  id: number;
  entry_uid: string;
  transaction_id: string;
  account_id: string;
  wallet_id: string;
  direction: 'DEBIT' | 'CREDIT';
  amount: number;
  currency: string;
  balance_after: number;
  created_at: string;
}

interface IdempotencyRecord {
  payloadHash: string;
  status: number;
  body: unknown;
}

export interface MockCallResult {
  status: number;
  body: unknown;
  replayed?: boolean;
  dropSocketAfterCommit?: boolean;
}

export class FinancialCoreMockStore {
  private wallets = new Map<string, FinancialCoreWallet>();
  private ownerToWalletId = new Map<string, string>();
  private transactions = new Map<string, FinancialCoreTransaction>();
  private reversedOriginalIds = new Set<string>();
  private idempotency = new Map<string, IdempotencyRecord>();
  private entrySeq = 1;
  private readonly systemMintAccountId = randomUUID();
  private readonly systemMintWalletId = randomUUID();

  public faults: MockFinancialCoreFaultState = {
    readyPostgresDown: false,
    failNextGrantAfterCommit: false,
    failNextReverseAfterCommit: false,
    nextStatusOverride: null,
    corruptNextResponse: false,
    delayNextMs: 0
  };

  seedWallet(wallet: FinancialCoreWallet): void {
    this.wallets.set(wallet.id, { ...wallet });
    this.ownerToWalletId.set(`${wallet.owner_id}:${wallet.currency}`, wallet.id);
  }

  getWallet(walletId: string): FinancialCoreWallet | undefined {
    return this.wallets.get(walletId);
  }

  getWalletByOwner(ownerId: string, currency = 'FCRED'): FinancialCoreWallet | undefined {
    const wId = this.ownerToWalletId.get(`${ownerId}:${currency}`);
    return wId ? this.wallets.get(wId) : undefined;
  }

  getTransaction(txId: string): FinancialCoreTransaction | undefined {
    return this.transactions.get(txId);
  }

  listWalletEntries(walletId: string) {
    return Array.from(this.transactions.values()).flatMap((tx) =>
      tx.entries
        .filter((e) => e.wallet_id === walletId)
        .map((e) => ({
          ...e,
          transaction_type: tx.transaction_type,
          reference_id: tx.reference_id,
          description: tx.description
        }))
    );
  }

  tamperTransactionAmount(txId: string, newAmount: number): void {
    const tx = this.transactions.get(txId);
    if (!tx) return;
    tx.entries = tx.entries.map((e) => ({ ...e, amount: newAmount }));
  }

  tamperWalletOwner(walletId: string, newOwnerId: string): void {
    const w = this.wallets.get(walletId);
    if (!w) return;
    this.ownerToWalletId.delete(`${w.owner_id}:${w.currency}`);
    w.owner_id = newOwnerId;
    this.ownerToWalletId.set(`${newOwnerId}:${w.currency}`, w.id);
  }

  deleteTransactionForTest(txId: string): void {
    this.transactions.delete(txId);
  }

  listAllTransactions(): FinancialCoreTransaction[] {
    return Array.from(this.transactions.values());
  }

  createWallet(idemKey: string, body: Record<string, unknown>, rawBody: string): MockCallResult {
    if (!idemKey) {
      return { status: 400, body: { code: 'idempotency_key_required', error: 'Idempotency-Key required' } };
    }
    const payloadHash = sha256(`wallet:${rawBody}`);
    const replay = this.checkIdempotency(`wallet:${idemKey}`, payloadHash);
    if (replay === 'conflict') {
      return { status: 409, body: { code: 'idempotency_conflict', error: 'idempotency conflict' } };
    }
    if (replay) return { status: replay.status, body: replay.body, replayed: true };

    const ownerId = String(body.owner_id ?? '');
    const currency = String(body.currency ?? 'FCRED');
    if (this.ownerToWalletId.has(`${ownerId}:${currency}`)) {
      return { status: 409, body: { code: 'wallet_already_exists', error: 'wallet already exists' } };
    }

    const now = new Date().toISOString();
    const wallet: FinancialCoreWallet = {
      id: randomUUID(),
      account_id: randomUUID(),
      owner_id: ownerId,
      owner_type: 'PLAYER',
      currency,
      available_balance: 0,
      reserved_balance: 0,
      posted_balance: 0,
      version: 1,
      status: 'ACTIVE',
      created_at: now,
      updated_at: now
    };
    this.seedWallet(wallet);
    this.idempotency.set(`wallet:${idemKey}`, { payloadHash, status: 201, body: wallet });
    return { status: 201, body: wallet };
  }

  grantCredits(idemKey: string, body: Record<string, unknown>, rawBody: string): MockCallResult {
    if (!idemKey) {
      return { status: 400, body: { code: 'idempotency_key_required', error: 'Idempotency-Key required' } };
    }
    const payloadHash = sha256(`grant:${rawBody}`);
    const replay = this.checkIdempotency(`grant:${idemKey}`, payloadHash);
    if (replay === 'conflict') {
      return { status: 409, body: { code: 'idempotency_conflict', error: 'idempotency conflict' } };
    }
    if (replay) return { status: replay.status, body: replay.body, replayed: true };

    const walletId = String(body.wallet_id ?? '');
    const amount = Number(body.amount ?? 0);
    const referenceId = String(body.reference_id ?? '');
    const wallet = this.wallets.get(walletId);
    if (!wallet) {
      return { status: 404, body: { code: 'wallet_not_found', error: 'wallet not found' } };
    }
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      return { status: 400, body: { code: 'invalid_amount', error: 'amount must be positive integer' } };
    }

    const txId = randomUUID();
    const now = new Date().toISOString();
    wallet.available_balance += amount;
    wallet.posted_balance += amount;
    wallet.version += 1;
    wallet.updated_at = now;

    const entries: StoredEntry[] = [
      {
        id: this.entrySeq++,
        entry_uid: randomUUID(),
        transaction_id: txId,
        account_id: this.systemMintAccountId,
        wallet_id: this.systemMintWalletId,
        direction: 'DEBIT',
        amount,
        currency: wallet.currency,
        balance_after: -wallet.posted_balance,
        created_at: now
      },
      {
        id: this.entrySeq++,
        entry_uid: randomUUID(),
        transaction_id: txId,
        account_id: wallet.account_id,
        wallet_id: wallet.id,
        direction: 'CREDIT',
        amount,
        currency: wallet.currency,
        balance_after: wallet.posted_balance,
        created_at: now
      }
    ];

    const tx: FinancialCoreTransaction = {
      id: txId,
      transaction_type: 'GRANT',
      reference_id: referenceId,
      idempotency_key: idemKey,
      reversed_transaction_id: null,
      description: String(body.description ?? ''),
      metadata: body.metadata,
      created_at: now,
      entries
    };
    this.transactions.set(txId, tx);
    this.idempotency.set(`grant:${idemKey}`, { payloadHash, status: 201, body: tx });

    const dropSocketAfterCommit = this.faults.failNextGrantAfterCommit;
    this.faults.failNextGrantAfterCommit = false;
    return { status: 201, body: tx, dropSocketAfterCommit };
  }

  reverseTransaction(
    idemKey: string,
    targetTxId: string,
    body: Record<string, unknown>,
    rawBody: string
  ): MockCallResult {
    if (!idemKey) {
      return { status: 400, body: { code: 'idempotency_key_required', error: 'Idempotency-Key required' } };
    }
    const payloadHash = sha256(`rev:${targetTxId}:${rawBody}`);
    const replay = this.checkIdempotency(`rev:${idemKey}`, payloadHash);
    if (replay === 'conflict') {
      return { status: 409, body: { code: 'idempotency_conflict', error: 'idempotency conflict' } };
    }
    if (replay) return { status: replay.status, body: replay.body, replayed: true };

    const original = this.transactions.get(targetTxId);
    if (!original) {
      return { status: 404, body: { code: 'transaction_not_found', error: 'transaction not found' } };
    }
    if (original.reversed_transaction_id) {
      return { status: 409, body: { code: 'cannot_reverse_reversal', error: 'cannot reverse reversal' } };
    }
    if (this.reversedOriginalIds.has(targetTxId)) {
      return { status: 409, body: { code: 'already_reversed', error: 'transaction already reversed' } };
    }

    const creditEntry = original.entries.find((e) => e.direction === 'CREDIT');
    const wallet = creditEntry ? this.wallets.get(creditEntry.wallet_id) : undefined;
    if (!wallet || !creditEntry) {
      return { status: 404, body: { code: 'wallet_not_found', error: 'wallet not found' } };
    }
    if (wallet.available_balance < creditEntry.amount) {
      return { status: 422, body: { code: 'insufficient_funds', error: 'insufficient available balance' } };
    }

    const revId = randomUUID();
    const now = new Date().toISOString();
    wallet.available_balance -= creditEntry.amount;
    wallet.posted_balance -= creditEntry.amount;
    wallet.version += 1;
    wallet.updated_at = now;

    const revTx: FinancialCoreTransaction = {
      id: revId,
      transaction_type: 'REVERSAL',
      reference_id: original.reference_id,
      idempotency_key: idemKey,
      reversed_transaction_id: original.id,
      description: String(body.reason ?? 'reversal'),
      metadata: body.metadata,
      created_at: now,
      entries: [
        {
          id: this.entrySeq++,
          entry_uid: randomUUID(),
          transaction_id: revId,
          account_id: wallet.account_id,
          wallet_id: wallet.id,
          direction: 'DEBIT',
          amount: creditEntry.amount,
          currency: wallet.currency,
          balance_after: wallet.posted_balance,
          created_at: now
        },
        {
          id: this.entrySeq++,
          entry_uid: randomUUID(),
          transaction_id: revId,
          account_id: this.systemMintAccountId,
          wallet_id: this.systemMintWalletId,
          direction: 'CREDIT',
          amount: creditEntry.amount,
          currency: wallet.currency,
          balance_after: -wallet.posted_balance,
          created_at: now
        }
      ]
    };

    this.reversedOriginalIds.add(targetTxId);
    this.transactions.set(revId, revTx);
    this.idempotency.set(`rev:${idemKey}`, { payloadHash, status: 201, body: revTx });

    const dropSocketAfterCommit = this.faults.failNextReverseAfterCommit;
    this.faults.failNextReverseAfterCommit = false;
    return { status: 201, body: revTx, dropSocketAfterCommit };
  }

  private checkIdempotency(key: string, hash: string): IdempotencyRecord | 'conflict' | null {
    const existing = this.idempotency.get(key);
    if (!existing) return null;
    if (existing.payloadHash !== hash) return 'conflict';
    return existing;
  }
}

function sha256(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}
