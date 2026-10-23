import { describe, expect, it } from 'vitest';
import { AuthService } from '../../src/core/auth.js';
import {
  InsufficientCreditsError,
  LedgerService,
  verifyLedgerInvariants
} from '../../src/core/ledger.js';
import { openDatabase } from '../../src/db/client.js';
import { SecretsManager } from '../../src/security/secrets.js';

describe('Double-Entry Ledger & Append-Only Invariants', () => {
  it('mantém soma zero, idempotência, saldo não-negativo e bloqueia UPDATE/DELETE', () => {
    const db = openDatabase(':memory:');
    try {
      const secrets = new SecretsManager({ db });
      const auth = new AuthService(db, secrets);
      const ledger = new LedgerService(db);

      const user = auth.register({
        email: 'ledger@core-zero.local',
        password: 'StrongSimPassword!2026',
        correlationId: 'test_ledger_1'
      });

      const tx1 = ledger.grantFictionalCredits({
        userId: user.id,
        amountMinor: 10000,
        idempotencyKey: 'grant_1',
        referenceId: 'pay_1'
      });
      expect(tx1.duplicated).toBe(false);

      // Repetição da mesma chave idempotente não duplica saldo
      const tx1Dup = ledger.grantFictionalCredits({
        userId: user.id,
        amountMinor: 10000,
        idempotencyKey: 'grant_1',
        referenceId: 'pay_1'
      });
      expect(tx1Dup.duplicated).toBe(true);
      expect(tx1Dup.txId).toBe(tx1.txId);
      expect(ledger.getUserBalance(user.id).availableMinor).toBe(10000);

      // Bloqueia reserva maior que saldo
      expect(() =>
        ledger.reserveCredits({
          userId: user.id,
          amountMinor: 12000,
          idempotencyKey: 'res_fail',
          referenceId: 'rnd_fail'
        })
      ).toThrow(InsufficientCreditsError);

      // Reserva e liquida
      ledger.reserveCredits({
        userId: user.id,
        amountMinor: 4000,
        idempotencyKey: 'res_ok',
        referenceId: 'rnd_ok'
      });
      expect(ledger.getUserBalance(user.id)).toEqual({
        userId: user.id,
        currency: 'FCT',
        availableMinor: 6000,
        reservedMinor: 4000,
        totalMinor: 10000
      });

      ledger.settleRound({
        userId: user.id,
        stakeMinor: 4000,
        payoutMinor: 8000,
        idempotencyKey: 'settle_ok',
        referenceId: 'rnd_ok'
      });
      expect(ledger.getUserBalance(user.id).availableMinor).toBe(14000);

      // Triggers append-only impedem mutação histórica
      expect(() =>
        db.prepare(`UPDATE ledger_entries SET signed_delta_minor = 999999`).run()
      ).toThrow(/append-only/);
      expect(() => db.prepare(`DELETE FROM ledger_transactions`).run()).toThrow(/append-only/);

      const inv = verifyLedgerInvariants(db);
      expect(inv.ok).toBe(true);
      expect(inv.globalEntriesSum).toBe(0);
    } finally {
      db.close();
    }
  });
});
