import { createHash, randomBytes } from 'node:crypto';
import type { SqliteDatabase } from '../db/client.js';
import { toPlainRow, toPlainRows, withTransaction } from '../db/client.js';
import { IdempotencyConflictError, type LedgerService } from './ledger.js';

// INVARIANTE CRÍTICA: este módulo NÃO importa nem consulta RiskEngine.
// O resultado de rodadas experimentais depende exclusivamente das seeds e do nonce.

export interface RoundRecord {
  id: string;
  userId: string;
  stakeMinor: number;
  payoutMinor: number;
  clientSeed: string;
  serverSeedHash: string;
  nonce: number;
  outcome: 'WIN' | 'LOSS' | null;
  status: 'RESERVED' | 'EXECUTED' | 'SETTLED' | 'CANCELLED';
  reserveTxId: string;
  settleTxId: string | null;
  createdAt: string;
  settledAt: string | null;
}

export class RoundsService {
  constructor(
    private readonly db: SqliteDatabase,
    private readonly ledger: LedgerService
  ) {}

  reserveRound(params: {
    userId: string;
    stakeMinor: number;
    clientSeed: string;
    idempotencyKey: string;
  }): RoundRecord {
    if (!Number.isSafeInteger(params.stakeMinor) || params.stakeMinor <= 0) {
      throw new Error('stakeMinor deve ser inteiro positivo');
    }

    return withTransaction(this.db, () => {
      const roundId = `rnd_${randomBytes(12).toString('hex')}`;
      const serverSeed = randomBytes(32).toString('hex');
      const serverSeedHash = createHash('sha256').update(serverSeed, 'utf8').digest('hex');

      const nonceRow = toPlainRow<{ next_nonce: number }>(
        this.db
          .prepare(`SELECT COALESCE(MAX(nonce), 0) + 1 AS next_nonce FROM game_rounds WHERE user_id = ?`)
          .get(params.userId)
      );
      const nonce = Number(nonceRow?.next_nonce ?? 1);

      const reserveTx = this.ledger.reserveCredits({
        userId: params.userId,
        amountMinor: params.stakeMinor,
        idempotencyKey: `round:reserve:${params.userId}:${params.idempotencyKey}`,
        referenceId: roundId
      });

      if (reserveTx.duplicated) {
        const existing = toPlainRow<{ id: string; stake_minor: number }>(
          this.db
            .prepare(`SELECT id, stake_minor FROM game_rounds WHERE reserve_tx_id = ?`)
            .get(reserveTx.txId)
        );
        if (existing) {
          if (existing.stake_minor !== params.stakeMinor) {
            throw new IdempotencyConflictError('Chave de idempotência de rodada reutilizada com valor diferente');
          }
          return this.getRoundById(existing.id, params.userId);
        }
      }

      const now = new Date().toISOString();
      this.db
        .prepare(
          `INSERT INTO game_rounds (
             id, user_id, stake_minor, payout_minor, client_seed, server_seed, server_seed_hash,
             nonce, outcome, status, reserve_tx_id, settle_tx_id, created_at, settled_at
           ) VALUES (?, ?, ?, 0, ?, ?, ?, ?, NULL, 'RESERVED', ?, NULL, ?, NULL)`
        )
        .run(
          roundId,
          params.userId,
          params.stakeMinor,
          params.clientSeed,
          serverSeed,
          serverSeedHash,
          nonce,
          reserveTx.txId,
          now
        );

      return this.getRoundById(roundId, params.userId);
    });
  }

  executeRound(roundId: string, userId: string): RoundRecord {
    return withTransaction(this.db, () => {
      const row = toPlainRow<{
        id: string;
        user_id: string;
        stake_minor: number;
        client_seed: string;
        server_seed: string;
        nonce: number;
        status: string;
      }>(this.db.prepare(`SELECT * FROM game_rounds WHERE id = ? AND user_id = ?`).get(roundId, userId));

      if (!row) {
        throw new Error(`Rodada '${roundId}' não encontrada`);
      }
      if (row.status === 'EXECUTED' || row.status === 'SETTLED') {
        return this.getRoundById(roundId, userId);
      }
      if (row.status !== 'RESERVED') {
        throw new Error(`Rodada '${roundId}' em estado inválido '${row.status}' para execução`);
      }

      const digest = createHash('sha256')
        .update(`${row.server_seed}:${row.client_seed}:${row.nonce}`, 'utf8')
        .digest();
      const firstByte = digest[0] ?? 0;
      const isWin = firstByte % 2 === 0;
      const outcome: 'WIN' | 'LOSS' = isWin ? 'WIN' : 'LOSS';
      const payoutMinor = isWin ? row.stake_minor * 2 : 0;

      this.db
        .prepare(`UPDATE game_rounds SET outcome = ?, payout_minor = ?, status = 'EXECUTED' WHERE id = ?`)
        .run(outcome, payoutMinor, roundId);

      return this.getRoundById(roundId, userId);
    });
  }

  settleRound(roundId: string, userId: string): RoundRecord {
    return withTransaction(this.db, () => {
      const row = toPlainRow<{
        id: string;
        user_id: string;
        stake_minor: number;
        payout_minor: number;
        status: string;
      }>(this.db.prepare(`SELECT * FROM game_rounds WHERE id = ? AND user_id = ?`).get(roundId, userId));

      if (!row) {
        throw new Error(`Rodada '${roundId}' não encontrada`);
      }
      if (row.status === 'SETTLED') {
        return this.getRoundById(roundId, userId);
      }
      if (row.status !== 'EXECUTED') {
        throw new Error(`Rodada '${roundId}' precisa estar EXECUTED antes de liquidar`);
      }

      const settleTx = this.ledger.settleRound({
        userId: row.user_id,
        stakeMinor: row.stake_minor,
        payoutMinor: row.payout_minor,
        idempotencyKey: `round:settle:${row.id}`,
        referenceId: row.id
      });

      const now = new Date().toISOString();
      this.db
        .prepare(`UPDATE game_rounds SET status = 'SETTLED', settle_tx_id = ?, settled_at = ? WHERE id = ?`)
        .run(settleTx.txId, now, row.id);

      return this.getRoundById(roundId, userId);
    });
  }

  getRoundById(roundId: string, userId: string): RoundRecord {
    const row = toPlainRow<{
      id: string;
      user_id: string;
      stake_minor: number;
      payout_minor: number;
      client_seed: string;
      server_seed_hash: string;
      nonce: number;
      outcome: 'WIN' | 'LOSS' | null;
      status: 'RESERVED' | 'EXECUTED' | 'SETTLED' | 'CANCELLED';
      reserve_tx_id: string;
      settle_tx_id: string | null;
      created_at: string;
      settled_at: string | null;
    }>(this.db.prepare(`SELECT * FROM game_rounds WHERE id = ? AND user_id = ?`).get(roundId, userId));

    if (!row) {
      throw new Error(`Rodada '${roundId}' não encontrada`);
    }
    return {
      id: row.id,
      userId: row.user_id,
      stakeMinor: row.stake_minor,
      payoutMinor: row.payout_minor,
      clientSeed: row.client_seed,
      serverSeedHash: row.server_seed_hash,
      nonce: row.nonce,
      outcome: row.outcome,
      status: row.status,
      reserveTxId: row.reserve_tx_id,
      settleTxId: row.settle_tx_id,
      createdAt: row.created_at,
      settledAt: row.settled_at
    };
  }

  listUserRounds(userId: string, limit = 50): RoundRecord[] {
    const rows = toPlainRows<{
      id: string;
      user_id: string;
      stake_minor: number;
      payout_minor: number;
      client_seed: string;
      server_seed_hash: string;
      nonce: number;
      outcome: 'WIN' | 'LOSS' | null;
      status: 'RESERVED' | 'EXECUTED' | 'SETTLED' | 'CANCELLED';
      reserve_tx_id: string;
      settle_tx_id: string | null;
      created_at: string;
      settled_at: string | null;
    }>(
      this.db
        .prepare(`SELECT * FROM game_rounds WHERE user_id = ? ORDER BY created_at DESC LIMIT ?`)
        .all(userId, limit)
    );

    return rows.map((row) => ({
      id: row.id,
      userId: row.user_id,
      stakeMinor: row.stake_minor,
      payoutMinor: row.payout_minor,
      clientSeed: row.client_seed,
      serverSeedHash: row.server_seed_hash,
      nonce: row.nonce,
      outcome: row.outcome,
      status: row.status,
      reserveTxId: row.reserve_tx_id,
      settleTxId: row.settle_tx_id,
      createdAt: row.created_at,
      settledAt: row.settled_at
    }));
  }
}
