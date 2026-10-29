import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/security/config.js';

async function main(): Promise<void> {
  const ctx = await buildApp({
    config: loadConfig({ ...process.env, NODE_ENV: 'test', LEDGER_MODE: 'local_unit_only', DB_PATH: ':memory:' })
  });
  try {
    const user = ctx.auth.register({
      email: 'recon@core-zero.local',
      password: 'StrongSimPassword!2026',
      correlationId: 'verify_recon_1'
    });

    // Operação 1: confirmada via webhook normal
    const op1 = await ctx.payments.createIntent({
      userId: user.id,
      provider: 'mock',
      amountMinor: 10000,
      idempotencyKey: 'recon_op_1',
      correlationId: 'verify_recon_op1',
      simulationMode: 'immediate_confirm'
    });
    assert.equal(op1.state, 'CONFIRMED');

    // Operação 2: webhook perdido (banco sintético liquidou, mas webhook não chegou)
    const op2 = await ctx.payments.createIntent({
      userId: user.id,
      provider: 'synthetic_bank',
      amountMinor: 7500,
      idempotencyKey: 'recon_op_2',
      correlationId: 'verify_recon_op2',
      simulationMode: 'delayed_confirm'
    });
    assert.equal(op2.state, 'PENDING');
    ctx.syntheticBankProvider.settleSyntheticTransfer(op2.providerTxId);

    const report = await ctx.reconciliation.run('verify_recon_run');
    assert.equal(report.ledgerInvariantsOk, true);
    assert.equal(report.autoReconciled, 1);
    assert.equal(report.unexplainedDivergences, 0);

    const balance = ctx.ledger.getUserBalance(user.id);
    assert.equal(balance.availableMinor, 17500);

    const outDir = resolve('reports');
    mkdirSync(outDir, { recursive: true });
    writeFileSync(resolve(outDir, 'reconciliation-latest.json'), JSON.stringify(report, null, 2), 'utf8');
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await ctx.close();
  }
}

void main();
