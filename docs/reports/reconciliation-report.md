# Relatório de Reconciliação Three-Way — `CORE_ZERO`

**Execução de referência:** `pnpm run verify:reconciliation` ([`scripts/verify-reconciliation.ts`](../../scripts/verify-reconciliation.ts))
**Artefato JSON gerado:** [`reports/reconciliation-latest.json`](../../reports/reconciliation-latest.json)

---

## 1. Modelo Three-Way

O motor `ReconciliationService` (`src/payments/reconciliation.ts`) cruza em cada execução:
1. **`payment_operations` (Local DB):** estado esperado, provedor e valor esperado em `FCT`.
2. **`provider.listOperations()` (Razão do Provedor Simulado):** estado e valor efetivamente registrados em `MockPaymentProvider`, `SyntheticBankProvider` e `WebhookTestProvider`.
3. **`ledger_transactions` + `verifyLedgerInvariants()` (Livro-Razão Double-Entry):** verificação de que operações `CONFIRMED` possuem `CREDIT_GRANT` (`payment:confirm:<id>`), operações `REVERSED` possuem `CREDIT_GRANT` e `CREDIT_REVERSAL` (`payment:reverse:<id>` — corrigido em `AUD-004`), soma global igual a zero e zero saldo negativo.

---

## 2. Resultado Real Obtido na Execução Mais Recente

```json
{
  "runId": "rec_29aed022-9449-48d6-beb9-c967ae56e939",
  "startedAt": "2026-12-03T19:54:30.989Z",
  "completedAt": "2026-12-03T19:54:30.990Z",
  "totalChecked": 2,
  "autoReconciled": 1,
  "findingsCount": 1,
  "unexplainedDivergences": 0,
  "ledgerInvariantsOk": true
}
```

### Detalhe do Achado Auto-Reconciliado
- **Operação:** `pay_b1d9fa94-89ed-4808-a922-620522ed78b0` (`synthetic_bank`)
- **Tipo:** `MISSED_WEBHOOK_AUTO_RECONCILED` (`severity: INFO`, `resolved: true`)
- **Transição aplicada:** `PENDING -> CONFIRMED` (`7500 FCT` creditados com chave idempotente `payment:confirm:<operationId>`)
- **Divergências não explicadas (`unexplainedDivergences`):** **`0`**
- **Invariantes do ledger (`ledgerInvariantsOk`):** **`true`**

---

## 3. Cobertura Adicional em Testes Automatizados

- `tests/integration/payment-scenarios.test.ts`: valida divergência de valor (`AMOUNT_MISMATCH` -> `RECONCILIATION_REQUIRED` sem creditar) e recuperação de DLQ.
- `tests/e2e/full-lifecycle.test.ts`: executa reconciliação administrativa via `POST /api/v1/admin/reconciliation/run` com `X-Admin-StepUp` ao fim da jornada das 4 missões (`unexplainedDivergences: 0`, `ledgerInvariantsOk: true`).
- `tests/security/audit-regressions.test.ts` (`AUD-004`): valida detecção `CRITICAL` (`MISSING_LEDGER_ENTRY`) caso uma operação `REVERSED` não possua `CREDIT_REVERSAL` no ledger.
