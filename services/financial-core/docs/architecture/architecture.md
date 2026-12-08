# Arquitetura — CORE_ZERO Financial Core

Este documento descreve a arquitetura técnica do núcleo financeiro transacional (`CORE_ZERO`), operando com créditos fictícios inteiros (`FCRED`, `int64`) e **PostgreSQL 17** como única fonte de verdade contábil.

---

## 1. Diagrama de Componentes

```mermaid
flowchart LR
    Client["Cliente / Game Server\n(Idempotency-Key + JSON int64)"] --> API["Wallet HTTP API\n(net/http + OTel + Strict JSON)"]
    API --> Ledger["Ledger Service\n(Partidas Dobradas + Two-Phase)"]
    API --> Cache["Redis Cache Não-Financeiro\n(Fail-Open / Metadados)"]
    API --> Metrics["Prometheus /metrics\n(4 Golden Signals)"]

    Ledger -->|ACID READ COMMITTED + FOR UPDATE| PG[("PostgreSQL 17\nFonte Única de Verdade")]
    Ledger -->|Snapshot REPEATABLE READ READ ONLY| PG

    Worker["Background Workers"] -->|SKIP LOCKED| PG
    Worker --> Outbox["Outbox Relay\n(At-Least-Once + Backoff Jitter)"]
    Worker --> Sweeper["Reservation Expiry Sweeper"]
    Outbox --> Sink["Event Consumers / Replay"]
```

---

## 2. Hierarquia Rígida de Locks (Anti-Deadlock)

Todas as operações de escrita seguem uma ordem total fixa de aquisição de locks no PostgreSQL, impedindo inversão de travas (`A -> B` vs `B -> A`) e corridas entre captura e cancelamento de reservas:

```mermaid
flowchart TD
    Step1["1. idempotency_keys\nINSERT ... ON CONFLICT DO NOTHING\nou SELECT ... FOR UPDATE"] --> Step2["2. wallet_reservations\nSELECT ... FOR UPDATE\n(quando captura/liberação)"]
    Step2 --> Step3["3. wallets\nSELECT ... WHERE id = ANY($1)\nORDER BY id ASC FOR UPDATE"]
    Step3 --> Step4["4. ledger_transactions + ledger_entries\nINSERT imutável + Trigger DEFERRABLE"]
    Step4 --> Step5["5. outbox_events + audit_events\nINSERT na mesma transação ACID"]
```

---

## 3. Fluxo Two-Phase Transfer (Reserva, Captura Total/Parcial e Cancelamento)

Inspirado no modelo de Two-Phase Transfers do TigerBeetle, porém executado atomicamente no PostgreSQL:

```mermaid
sequenceDiagram
    participant C as Cliente
    participant S as Ledger Service
    participant DB as PostgreSQL 17

    C->>S: POST /v1/reservations (amount=200, Idempotency-Key)
    S->>DB: BEGIN + Lock Wallet (FOR UPDATE)
    S->>DB: available -= 200, reserved += 200 (posted inalterado)
    S->>DB: INSERT wallet_reservations (PENDING) + outbox + audit
    DB-->>S: COMMIT
    S-->>C: 201 Created (status=PENDING)

    alt Captura Total ou Parcial (ex: amount=120)
        C->>S: POST /v1/reservations/{id}/capture (amount=120)
        S->>DB: Lock reservation -> Lock wallets ORDER BY id ASC
        S->>DB: reserved -= 200, available += 80 (troco)
        S->>DB: INSERT ledger_tx (RESERVATION_CAPTURE) + 2 entries (120)
        S->>DB: UPDATE reservation -> CAPTURED + outbox + audit
        DB-->>S: COMMIT
        S-->>C: 200 OK (status=CAPTURED, captured_amount=120)
    else Cancelamento (Release) ou Expiração
        C->>S: POST /v1/reservations/{id}/release
        S->>DB: Lock reservation -> Lock source wallet
        S->>DB: reserved -= 200, available += 200
        S->>DB: UPDATE reservation -> RELEASED + outbox + audit
        DB-->>S: COMMIT
        S-->>C: 200 OK (status=RELEASED)
    end
```

---

## 4. Transactional Outbox & Event Replay

```mermaid
flowchart LR
    Tx["Transação Financeira ACID"] -->|Mesmo COMMIT| OutboxTbl[("outbox_events\n(id BIGSERIAL, status=PENDING)")]
    OutboxTbl -->|SELECT ... FOR UPDATE SKIP LOCKED| Relay["Outbox Relay"]
    Relay -->|Sucesso| Pub["status = PUBLISHED"]
    Relay -->|Falha| Retry["status = FAILED\nattempts++ / backoff + full jitter"]
    OutboxTbl -->|ORDER BY id ASC| Replay["ReplayEvents(afterID)\nReconstrução Determinística"]
```

---

## 5. Modelo Entidade-Relacionamento (9 Entidades Principais)

```mermaid
erDiagram
    accounts ||--|| wallets : "1:1"
    wallets ||--o{ ledger_entries : "registra"
    ledger_transactions ||--|{ ledger_entries : "exige >=2 balanceadas"
    ledger_transactions ||--o| ledger_transactions : "reversed_transaction_id (unico)"
    wallets ||--o{ wallet_reservations : "origem/destino"
    ledger_transactions ||--o| wallet_reservations : "liquida captura"

    accounts {
        uuid id PK
        text code UK
        text account_type
        boolean allow_negative
    }
    wallets {
        uuid id PK
        uuid account_id UK
        bigint available_balance
        bigint reserved_balance
        bigint posted_balance
        bigint version
    }
    ledger_transactions {
        uuid id PK
        text transaction_type
        uuid reversed_transaction_id UK
        bigint created_xact_id
    }
    ledger_entries {
        bigint id PK
        uuid transaction_id FK
        text direction
        bigint amount
        bigint balance_after
    }
    wallet_reservations {
        uuid id PK
        bigint amount
        bigint captured_amount
        text status
        timestamptz expires_at
    }
    idempotency_keys {
        text operation PK
        text key PK
        text request_hash
        text status
    }
    outbox_events {
        bigint id PK
        text event_type
        text status
    }
    reconciliation_runs {
        uuid id PK
        text status
        int discrepancy_count
    }
    audit_events {
        bigint id PK
        text action
        text entity_id
    }
```
