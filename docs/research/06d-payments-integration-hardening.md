# Pesquisa Técnica 06D — Integração Financial Core, Leases de Worker e Hardening

> **Escopo:** Fundamentação arquitetural da Missão 06D (Terminal 4 — Payment Simulator, Webhook Processor, Risk Engine, Reconciliação Distribuída e Security Hardening) em ambiente privado loopback (`LOCAL_ONLY = TRUE`, sem dinheiro real e sem provedores ativos). Documento complementar à [Pesquisa 04](./04-payments-security.md).

---

## 1. Referências Estuadas

1. **`stripe/stripe-mock` & `wiremock/wiremock`:** contratos simulados fiéis ao OpenAPI, injeção determinística de falhas pós-commit (*lost-response*), timeouts, respostas malformadas e idempotência com replay explícito (`Idempotent-Replay: true`).
2. **`OWASP/ASVS` (v4/v5) & `OWASP/CheatSheetSeries`:** fronteiras de autorização (anti-BOLA/IDOR), step-up MFA administrativo, validação estrita de schema na borda, prevenção de SSRF em clientes HTTP internos, comparação em tempo constante e sanitização de logs.
3. **`grafana/k6`:** testes de carga progressivos com métricas de latência (`p95`/`p99`), taxa de erro (`0%` 5xx) e checagem de invariantes pós-carga.
4. **`aquasecurity/trivy`, `gitleaks/gitleaks`, `CycloneDX/cyclonedx-node-npm`:** varredura contínua de vulnerabilidades/misconfigs (incluindo `HEALTHCHECK` em Dockerfiles), detecção zero-leak de segredos e geração local de SBOM CycloneDX.

---

## 2. Análise dos 15 Tópicos Obrigatórios

### 2.1 Payment State Machines & Idempotência
- Transições explícitas com lock otimista (`version`) e histórico *append-only* (`payment_state_history`).
- Chave de idempotência vinculada ao par `(user_id, payload_sha256)`: reenvios idênticos retornam o registro existente; colisão de titular ou payload retorna `409 IDEMPOTENCY_CONFLICT` e gera `RiskEvent`.
- Nenhuma operação já confirmada (`CONFIRMED` com `financial_core_tx_id`) pode ser reexecutada no provedor/ledger sem validação prévia de identidade (`owner_id`, `wallet_id`, `amount`, `reference_id`).

### 2.2 Webhook Idempotency & Transactional Inbox
- **Persist-before-process:** todo evento assinado válido é gravado em `webhook_events` (`event_id PRIMARY KEY`, `payload_sha256`) e enfileirado em `webhook_jobs` na mesma transação ACID antes de responder `202 Accepted`.
- Eventos duplicados de `event_id` retornam deduplicação segura sem enfileirar segundo job.

### 2.3 Transactional Outbox vs Chamadas HTTP Idempotentes ao Financial Core
- O Financial Core (Terminal 1) mantém seu próprio Transactional Outbox (`/v1/outbox-events`) e ledger double-entry em PostgreSQL (`FCRED`).
- Ao liquidar uma confirmação ou reversão no runtime integrado (`LEDGER_MODE=financial_core`), o Terminal 4 atua como cliente HTTP loopback com `Idempotency-Key` determinístico (`t04:grant:<operationId>`, `t04:reverse:<operationId>`), persistindo `financial_core_tx_id` / `financial_core_reversal_tx_id` localmente e tratando quedas pós-commit via replay seguro.

### 2.4 Event Ordering & Out-of-Order Delivery
- Chegada antecipada de `payment.confirmed` antes de `payment.processing` aciona verificação *out-of-band* no provedor simulado antes da liquidação.
- Eventos atrasados (`payment.processing` ou `payment.failed` após estado avançado) recebem estado `IGNORED_STALE` sem regredir a máquina de estados.
- Confirmações recebidas após estado terminal (`FAILED`, `CANCELLED`, `REVERSED`) escalam para `RECONCILIATION_REQUIRED` + `RiskEvent` + DLQ.

### 2.5 Worker Lease Expiration, Atomic Claiming & Fencing Tokens
- **Distinção fundamental:** a fila local oferece entrega **at-least-once** (um job pode ser tentado mais de uma vez após queda ou timeout), enquanto o efeito contábil final é **exactly-once** graças à combinação de:
  1. Claim atômico em SQLite (`PENDING`/`RETRYING` -> `PROCESSING`) com `lease_owner`, `lease_expires_at`, `processing_started_at` e incremento de `fencing_token`.
  2. Recuperação automática (`reclaimExpiredLeases`): jobs presos em `PROCESSING` com `lease_expires_at <= now` são reencaminhados para `RETRYING` (incrementando `reclaimed_count` e `attempts`) ou movidos para `DEAD_LETTERED` ao atingir `max_attempts`.
  3. **Fencing check na gravação:** toda conclusão/retry/DLQ valida `WHERE id = ? AND lease_owner = ? AND fencing_token = ?`, impedindo que um worker lento (*zombie*) sobrescreva trabalho já retomado por outro worker.

### 2.6 Retry Policies, Circuit Breakers & Dead-Letter Queues (DLQ)
- Timeout por chamada (`AbortSignal.timeout`), *full jitter exponential backoff*, orçamento de retries (`RetryBudget`) e `CircuitBreakerStore` persistido em SQLite para provedores externos simulados.
- Erros transitórios do Financial Core (`5xx`, timeout, erro de rede) disparam `RETRYING` até `max_attempts`; exaustão ou conflito estrutural move o item para `webhook_dlq` (`OPEN`) com suporte a replay administrativo auditado.

### 2.7 Reconciliação Distribuída & Compensação
- A reconciliação cruzada (`ReconciliationService`) compara 4 fontes em modo integrado: `payment_operations`, `webhook_events`/`webhook_jobs`, `PaymentProvider` simulado e `FinancialCore` (`GET /v1/transactions/{id}` e `GET /v1/owners/{owner_id}/wallet`).
- Valida `CREDIT_GRANT`, `CREDIT_REVERSAL`, proprietário (`owner_id`), quantia e disponibilidade, classificando divergências como `RECONCILIATION_REQUIRED` sem jamais corrigir saldo por sobrescrita direta.

### 2.8 Authorization Boundaries, Secret Management & Supply Chain
- Endpoints internos do Financial Core (`POST /v1/grants`, `POST /v1/transactions/{id}/reverse`) exigem credencial administrativa (`X-API-Key` / `Bearer`) segregada de chaves de cliente/webhook e nunca exposta ao frontend.
- Adapter impõe política anti-SSRF estrita para loopback (`127.0.0.1`, `localhost`, `::1`).
- Supply chain mantém zero vulnerabilidades no `pnpm audit`, SBOM CycloneDX local e `HEALTHCHECK` explícito em `infra/Dockerfile.payments`.
