# Garantias de Entrega e Idempotência de Webhooks (`At-Least-Once` vs `Exactly-Once`)

**Módulo:** `src/webhooks/{processor.ts,lease.ts,worker.ts}`, `src/payments/{service.ts,financial-settlement.ts}`

---

## 1. Distinção Arquitetural Obrigatória

O subsistema de webhooks do Terminal 4 **não** assume entrega *exactly-once* de rede ou fila. Em sistemas distribuídos com SQLite + HTTP sobre loopback, falhas de processo, timeouts e reinicializações tornam a entrega inevitavelmente **at-least-once**. A invariante financeira garantida pelo sistema é:

| Camada | Garantia Real | Mecanismo Responsável |
| --- | --- | --- |
| **Transporte HTTP / Ingestão (`POST /api/v1/webhooks/:provider`)** | **At-least-once** (com deduplicação rápida de inbox) | `webhook_events.event_id PRIMARY KEY` + `payload_sha256` em `src/webhooks/processor.ts`. |
| **Fila de Execução (`webhook_jobs`)** | **At-least-once** com recuperação de falha | Claim atômico + `lease_owner` + `lease_expires_at` + `reclaimExpiredLeases` + `fencing_token` em `src/webhooks/lease.ts`. |
| **Máquina de Estados Local (`payment_operations`)** | **Transição única por versão** | Optimistic locking (`WHERE id = ? AND version = ?`) + `assertValidTransition`. |
| **Liquidação no SSoT (`Financial Core`)** | **Exactly-once business effect** | Chave `Idempotency-Key` determinística por operação (`t04:grant:<opId>`, `t04:reverse:<opId>`) validada pelo PostgreSQL ACID do Terminal 1 + verificação de identidade (`verifyConfirmedWithFinancialCore`). |

---

## 2. Invariantes Contra Duplicação e Reordenação

1. **Duplicação após reinicialização:** mesmo que o servidor reinicie e o mesmo webhook assinado (dentro da janela temporal) seja reenviado, `WebhookProcessor.ingest` detecta `event_id` existente em `webhook_events` e retorna `{ duplicated: true }` sem enfileirar novo job; caso outro `eventId` traga `payment.confirmed` para a mesma operação já confirmada, `PaymentService.confirmAndCredit` verifica `financial_core_tx_id` via `GET /v1/transactions/{id}` sem emitir novo crédito.
2. **Eventos fora de ordem:**
   - `payment.confirmed` antes de `payment.processing`: valida estado *out-of-band* no provedor simulado antes de liquidar.
   - `payment.processing` ou `payment.failed` atrasado após `CONFIRMED`: encerrado como `IGNORED_STALE` sem regredir saldo nem estado.
   - `payment.confirmed` após estado terminal incompatível (`FAILED`, `CANCELLED`, `REVERSED`): transita para `RECONCILIATION_REQUIRED`, emite `RiskEvent(RECORD_INCONSISTENCY)` e move para DLQ.
3. **Processamento parcial (falha após commit remoto):** se o Financial Core confirmar `/v1/grants` mas a conexão cair ou o worker reiniciar antes de atualizar SQLite, a próxima execução (ou reconciliação) reutiliza `t04:grant:<opId>`, recebe `Idempotent-Replay: true` com o mesmo `transaction.id` e converge localmente sem duplicar créditos.
4. **Escrita zumbi pós-expiração de lease:** qualquer gravação tardia de worker lento falha em `WHERE id = ? AND lease_owner = ? AND fencing_token = ?` (`webhook.stale_lease_write_blocked`).
