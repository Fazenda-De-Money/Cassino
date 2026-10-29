# Relatório de Reconciliação Three-Way & Cross-Service — `CORE_ZERO`

**Execução de referência:** `pnpm run verify:reconciliation` ([`scripts/verify-reconciliation.ts`](../../scripts/verify-reconciliation.ts))
**Artefato JSON gerado:** [`reports/reconciliation-latest.json`](../../reports/reconciliation-latest.json)

---

## 1. Modelo Three-Way & Cross-Service

O motor `ReconciliationService` (`src/payments/reconciliation.ts`) + `CrossServiceReconciliation` (`src/payments/reconciliation-cross.ts`) cruza em cada execução:
1. **`payment_operations` (Local DB):** estado esperado, provedor, `payload_sha256`, `ledger_mode` e vínculos `financial_core_tx_id` / `financial_core_reversal_tx_id`.
2. **`provider.listOperations()` (Razão do Provedor Simulado):** estado e valor efetivamente registrados em `MockPaymentProvider`, `SyntheticBankProvider` e `WebhookTestProvider`.
3. **`ledger_transactions` (local) ou `FinancialCoreAdapter` (cross-service):** em `local_unit_only`, valida `verifyLedgerInvariants()`; em `financial_core`, consulta wallet, extrato e auditoria do Financial Core por `ReconciliationRunCache` para verificar grants (`CREDIT_GRANT`) e reversões (`CREDIT_REVERSAL`).

---

## 2. Resultado Real Obtido na Execução Mais Recente (`local_unit_only`)

```json
{
  "runId": "rec_82945374-2a82-4ab1-a8af-b91c5617371b",
  "startedAt": "2026-12-03T21:01:43.603Z",
  "completedAt": "2026-12-03T21:01:43.604Z",
  "totalChecked": 2,
  "autoReconciled": 1,
  "findingsCount": 1,
  "unexplainedDivergences": 0,
  "ledgerInvariantsOk": true,
  "ledgerMode": "local_unit_only",
  "financialCoreChecked": 0
}
```

### Detalhe do Achado Auto-Reconciliado
- **Operação:** `pay_7e999b79-0a22-400a-8661-8a0c7206c06a` (`synthetic_bank`)
- **Tipo:** `MISSED_WEBHOOK_AUTO_RECONCILED` (`severity: INFO`, `resolved: true`)
- **Transição aplicada:** `PENDING -> CONFIRMED` (`7500 FCT` creditados)
- **Divergências não explicadas (`unexplainedDivergences`):** **`0`**
- **Invariantes do ledger (`ledgerInvariantsOk`):** **`true`**

---

## 3. Cobertura Cross-Service e Testes Automatizados (Missão 06D)

- `tests/integration/cross-service-reconciliation.test.ts` (**3 testes**): cobre os **9 cenários cross-service** (`FC_ORPHAN_GRANT`, `MISSING_FC_GRANT`, `FC_AMOUNT_MISMATCH`, `FC_OWNER_MISMATCH`, `FC_UNTRACKED_REVERSAL`, `MISSING_FC_REVERSAL`, `FC_GRANT_PENDING_TIMEOUT`, `LOCAL_ORPHAN_PENDING` e `WEBHOOK_REPLAY_DIVERGENCE`), além de `AUTO_LINK_EXISTING_GRANT`.
- `tests/integration/payment-scenarios.test.ts`: valida divergência de valor (`AMOUNT_MISMATCH` -> `RECONCILIATION_REQUIRED` sem creditar) e recuperação de DLQ.
- `tests/e2e/full-lifecycle.test.ts` e `tests/e2e/integrated-mission06d.test.ts`: validam reconciliação administrativa em fluxo ponta a ponta (`unexplainedDivergences: 0`).
- **Otimização por run (`ReconciliationRunCache`):** elimina consultas N+1 ao Financial Core por usuário/carteira, reduzindo a latência da reconciliação em carga (`100` operações contra mock loopback) de **`86.703 ms` para `4.324 ms`**.
