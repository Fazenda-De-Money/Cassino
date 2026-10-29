import assert from 'node:assert/strict';
import { buildApp } from '../src/app.js';
import { verifyLedgerInvariants } from '../src/core/ledger.js';
import { loadConfig } from '../src/security/config.js';

async function main(): Promise<void> {
  const ctx = await buildApp({
    config: loadConfig({ ...process.env, NODE_ENV: 'test', LEDGER_MODE: 'local_unit_only', DB_PATH: ':memory:' })
  });
  try {
    const user = ctx.auth.register({
      email: 'invariants@core-zero.local',
      password: 'StrongSimPassword!2026',
      correlationId: 'verify_invariants_1'
    });

    const op = await ctx.payments.createIntent({
      userId: user.id,
      provider: 'webhook_test',
      amountMinor: 25000,
      idempotencyKey: 'inv_check_1',
      correlationId: 'verify_invariants_2',
      simulationMode: 'manual'
    });

    const env = ctx.webhookTestProvider.buildSignedEnvelope({
      eventType: 'payment.confirmed',
      operationId: op.id,
      providerTxId: op.providerTxId,
      amountMinor: 25000
    });

    const first = ctx.webhookProcessor.ingest({
      provider: 'webhook_test',
      rawBody: env.rawBody,
      signatureHeader: env.signatureHeader,
      eventIdHeader: env.eventId,
      sourceIp: '127.0.0.1',
      requestId: 'verify_invariants_wh_1'
    });
    assert.equal(first.status, 'accepted');

    // Envio duplicado idempotente
    const dup = ctx.webhookProcessor.ingest({
      provider: 'webhook_test',
      rawBody: env.rawBody,
      signatureHeader: env.signatureHeader,
      eventIdHeader: env.eventId,
      sourceIp: '127.0.0.1',
      requestId: 'verify_invariants_wh_dup'
    });
    assert.equal(dup.status, 'duplicate_ignored');

    await ctx.webhookWorker.drain();

    const round = ctx.rounds.reserveRound({
      userId: user.id,
      stakeMinor: 5000,
      clientSeed: 'client_seed_invariants_01',
      idempotencyKey: 'inv_round_1'
    });
    ctx.rounds.executeRound(round.id, user.id);
    const settled = ctx.rounds.settleRound(round.id, user.id);

    // Prova que RiskEngine não interfere no resultado de rodada
    const expectedBal = 25000 - 5000 + settled.payoutMinor;
    const balance = ctx.ledger.getUserBalance(user.id);
    assert.equal(balance.availableMinor, expectedBal);
    assert.equal(balance.reservedMinor, 0);

    const inv = verifyLedgerInvariants(ctx.db);
    assert.equal(inv.ok, true, `Violações encontradas: ${inv.violations.join('; ')}`);

    console.log(
      JSON.stringify(
        {
          ok: true,
          accountsChecked: inv.accountsChecked,
          transactionsChecked: inv.transactionsChecked,
          globalEntriesSum: inv.globalEntriesSum,
          userBalanceAvailableMinor: balance.availableMinor
        },
        null,
        2
      )
    );
  } finally {
    await ctx.close();
  }
}

void main();
