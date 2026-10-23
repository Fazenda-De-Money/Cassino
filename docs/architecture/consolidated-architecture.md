# Arquitetura Consolidada — `CORE_ZERO` (Missões 01–04)

> **Aviso:** Ambiente privado de simulação financeira e segurança operando exclusivamente em loopback (`127.0.0.1`) com créditos fictícios (`FCT`, `FCRED`, `VCR`). Não há integração financeira real ativa.

---

## 1. Visão Geral das 4 Missões no Monorepo

| Missão | Stack & Módulos Principais | Responsabilidade Consolidada |
| --- | --- | --- |
| **Missão 01 — Financial Core** | `src/core/ledger.ts` (SQLite ACID) + `internal/ledger/ledger.go` + `../core-zero-financial-core` | Livro-razão *double-entry* append-only, contas de sistema (`SYSTEM_TREASURY`, `SYSTEM_HOUSE_POOL`) e contas de usuário (`AVAILABLE`, `RESERVED`), idempotência forte e verificação de invariantes (`SUM = 0`, zero saldo negativo). |
| **Missão 02 — Game Engine & RNG** | `cmd/*`, `internal/engine`, `internal/rng`, `internal/model`, `internal/verifier`, `sim/`, além de `src/core/rounds.ts` (ponte HTTP integrada) | Motor determinístico/verificável com RNG criptográfico isolado (`detrng` proibido no runtime), commit-reveal (`server_seed_hash`), máquina de estados crash-safe e simulador Monte Carlo em Python. |
| **Missão 03 — Player & PAM Backoffice** | `apps/backoffice/` (Next.js) + `src/core/auth.ts`, `src/routes/auth.ts` | Autenticação `scrypt`/Argon2, RBAC hierárquico, controle de sessões, proteção contra força bruta, step-up HMAC/TOTP, Maker-Checker e log de auditoria imutável. |
| **Missão 04 — Payments, Risk & Security** | `src/payments/*`, `src/webhooks/*`, `src/risk/*`, `src/security/*`, `src/routes/*`, `.github/workflows/*`, `load/k6/*` | Provedores simulados, máquina de 8 estados, ingestão e processamento assíncrono de webhooks HMAC, DLQ + replay, circuit breaker persistido, reconciliação three-way, Risk Engine explicável (9 regras), hardening HTTP, backup assinado e gates DevSecOps. |

---

## 2. Diagrama de Componentes (Integração Missão 04)

```mermaid
flowchart LR
  Client["Cliente / k6 (127.0.0.1)"] -->|"HTTPS/HTTP Loopback + Bearer + StepUp"| Fastify["Fastify Hardened API (src/app.ts)"]
  ProviderSim["Provedores Simulados\n(Mock / SyntheticBank / WebhookTest)"] -->|"POST /webhooks/:provider\nRawBody + X-CoreZero-Signature"| WebhookIn["WebhookProcessor\n(HMAC + Timestamp + Replay + Persist)"]

  Fastify --> Auth["AuthService & StepUp\n(src/core/auth.ts, stepup.ts)"]
  Fastify --> PaySvc["PaymentService\n(8 Estados + CircuitBreaker + Full Jitter)"]
  Fastify --> Rounds["RoundsService\n(Isolado de RiskEngine)"]
  Fastify --> RiskAPI["Risk & Admin API\n(RBAC + X-Admin-StepUp)"]

  WebhookIn -->|"202 Accepted"| Jobs["SQLite webhook_jobs\n(BEGIN IMMEDIATE)"]
  Jobs --> Worker["WebhookWorker\n(Claim atômico + Retry + DLQ)"]
  Worker -->|"Confirmação / Reversão Atômica"| PaySvc
  PaySvc -->|"Partidas Dobradas Idempotentes"| Ledger["Double-Entry Ledger\n(Triggers Append-Only)"]
  Rounds -->|"Reserva / Liquidação"| Ledger

  Recon["ReconciliationService\n(Three-Way: Local x Provedor x Ledger)"] --> PaySvc
  Recon --> ProviderSim
  Recon --> Ledger

  Auth --> Risk["RiskEngine\n(9 Regras + Score Explicável + Alertas + Fila + Contestações)"]
  Fastify --> Risk
  PaySvc --> Risk
  Worker --> Risk
  Recon --> Risk
```

---

## 3. Máquina de Estados de Pagamentos (8 Estados)

```mermaid
stateDiagram-v2
  [*] --> CREATED
  CREATED --> PENDING
  CREATED --> PROCESSING
  CREATED --> CONFIRMED
  CREATED --> FAILED
  CREATED --> CANCELLED
  CREATED --> RECONCILIATION_REQUIRED

  PENDING --> PROCESSING
  PENDING --> CONFIRMED
  PENDING --> FAILED
  PENDING --> CANCELLED
  PENDING --> RECONCILIATION_REQUIRED

  PROCESSING --> CONFIRMED
  PROCESSING --> FAILED
  PROCESSING --> RECONCILIATION_REQUIRED

  CONFIRMED --> REVERSED
  CONFIRMED --> RECONCILIATION_REQUIRED

  FAILED --> RECONCILIATION_REQUIRED: Conflito tardio
  CANCELLED --> RECONCILIATION_REQUIRED: Conflito tardio
  REVERSED --> RECONCILIATION_REQUIRED: Conflito tardio

  RECONCILIATION_REQUIRED --> CONFIRMED
  RECONCILIATION_REQUIRED --> FAILED
  RECONCILIATION_REQUIRED --> REVERSED
  RECONCILIATION_REQUIRED --> CANCELLED
```

---

## 4. Fluxo de Ingestão de Webhooks, Retry, DLQ e Reconciliação

1. **Ingestão (`WebhookProcessor.ingest`):** lê `rawBody` intacto antes de qualquer JSON parse; valida `X-CoreZero-Signature` (`t=<sec>,v1=<hex>,kid=<kid>`) via `timingSafeEqual` e janela de replay `±300s`; rejeita inválidos com `401` + `RiskEvent(ABNORMAL_TOKEN_USAGE)`.
2. **Persist-Before-Process:** grava `webhook_events` (`event_id PRIMARY KEY`) e cria `webhook_jobs` (`PENDING`) na mesma transação `BEGIN IMMEDIATE`, respondendo `202 Accepted`. Eventos repetidos retornam `200 duplicate_ignored` sem re-enfileirar.
3. **Worker Assíncrono (`WebhookWorker`):** faz claim atômico (`status = 'PROCESSING'`), valida origem/txId/valor/estado, realiza checagem *out-of-band* no provedor simulado em eventos fora de ordem e aplica crédito ou estorno atomicamente com o ledger.
4. **Falha Recuperável & DLQ:** falhas transientes sofrem backoff exponencial com **full jitter** até `max_attempts`; esgotadas as tentativas ou diante de divergência, o job é movido para `webhook_dlq` (`OPEN`) preservando `raw_payload` para inspeção e replay administrativo idempotente.
5. **Reconciliação Three-Way (`ReconciliationService.run`):** cruza `payment_operations × provider.listOperations() × ledger_transactions` + `verifyLedgerInvariants()`, recuperando automaticamente webhooks perdidos (*missed webhooks*) quando valores coincidem e sinalizando divergências.
