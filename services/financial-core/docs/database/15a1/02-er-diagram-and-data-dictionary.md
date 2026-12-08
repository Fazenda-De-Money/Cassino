# Diagrama ER, Dicionário de Dados e Avaliação de Schemas — Missão 15A.1

---

## 1. Diagrama ER Completo (Estado Real Verificado em `corezero_15a1`)

Total de tabelas existentes após `migrations/000001..000009`: **13 tabelas físicas** (`10` de domínio em `public` com `FORCE RLS`, `1` de controle `public.schema_migrations`, e `2` em `presentation` com `FORCE RLS`), além do schema auxiliar `fc_sec` (funções de contexto transacional).

```mermaid
erDiagram
    accounts ||--|| wallets : "account_id (UNIQUE)"
    wallets ||--o{ ledger_entries : "wallet_id"
    accounts ||--o{ ledger_entries : "account_id"
    ledger_transactions ||--o{ ledger_entries : "transaction_id (same_xact + balanced)"
    ledger_transactions ||--o| ledger_transactions : "reversed_transaction_id (UNIQUE WHERE NOT NULL)"
    wallets ||--o{ wallet_reservations : "source_wallet_id"
    wallets ||--o{ wallet_reservations : "destination_wallet_id"
    ledger_transactions ||--o{ wallet_reservations : "ledger_transaction_id"
    demo_catalog_entries ||--o{ asset_references : "demo_entry_id (ON DELETE RESTRICT)"

    accounts {
        uuid id PK
        text code UK
        text account_type
        text currency
        text status
    }
    wallets {
        uuid id PK
        uuid account_id FK
        text owner_id
        text owner_type
        bigint available_balance
        bigint reserved_balance
        bigint posted_balance
        bigint version
    }
    ledger_transactions {
        uuid id PK
        text transaction_type
        text reference_id
        text idempotency_key
        uuid reversed_transaction_id FK
        bigint created_xact_id
    }
    ledger_entries {
        bigserial id PK
        uuid entry_uid UK
        uuid transaction_id FK
        uuid account_id FK
        uuid wallet_id FK
        text direction
        bigint amount
        bigint balance_after
    }
    wallet_reservations {
        uuid id PK
        uuid source_wallet_id FK
        uuid destination_wallet_id FK
        uuid ledger_transaction_id FK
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
        uuid resource_id
        timestamptz expires_at
    }
    outbox_events {
        bigserial id PK
        uuid event_uid UK
        text aggregate_type
        uuid aggregate_id
        text status
        uuid claim_id
        timestamptz lease_expires_at
    }
    reconciliation_runs {
        uuid id PK
        text status
        bigint total_debits
        bigint total_credits
        int discrepancy_count
    }
    audit_events {
        bigserial id PK
        uuid event_uid UK
        text actor_type
        text actor_id
        text action
        text entity_id
    }
    revoked_tokens {
        text jti PK
        text subject
        text revoked_by
        timestamptz expires_at
    }
    schema_migrations {
        text version PK
        text checksum_sha256
        bigint execution_ms
        text applied_by
        timestamptz applied_at
    }
    demo_catalog_entries {
        uuid id PK
        text slug UK
        text availability
        text local_route
        boolean is_catalog_v1
        text license_status
    }
    asset_references {
        uuid id PK
        uuid demo_entry_id FK
        text asset_key
        text asset_kind
        text relative_path
        text sha256_hex
        bigint byte_size
    }
```

---

## 2. Dicionário de Dados, Proprietários e Governança

Todas as 13 tabelas pertencem fisicamente à role `NOLOGIN` **`cz_fc_owner`** (`V05 PASS`).

| Schema.Tabela | Serviço Responsável | RLS | Classificação | Retenção / Política |
|---|---|---|---|---|
| `public.accounts` | Financial Core (T1) | `FORCE RLS` (4) | Contábil sintética | Permanente enquanto conta existir |
| `public.wallets` | Financial Core (T1) | `FORCE RLS` (4) | Saldo `FCRED` sintético (`fillfactor=70`) | Permanente (`owner_id` imutável via trigger) |
| `public.ledger_transactions` | Financial Core (T1) | `FORCE RLS` (3) | Contábil imutável (WORM) | Permanente (trigger `forbid_mutation`) |
| `public.ledger_entries` | Financial Core (T1) | `FORCE RLS` (3) | Partidas dobradas `BIGINT` (WORM) | Permanente (`same_xact` + `forbid_mutation`) |
| `public.wallet_reservations` | Financial Core (T1) | `FORCE RLS` (4) | Ciclo de reserva/captura | Retenção histórica após resolução |
| `public.idempotency_keys` | Financial Core (T1) | `FORCE RLS` (4) | Operacional de serviço | `expires_at` (`7d`) com poda controlada |
| `public.outbox_events` | Financial Core (T1) | `FORCE RLS` (5) | Eventos assíncronos (`CLAIMED`/`DEAD_LETTER`) | Limpeza apenas após publicação confirmada |
| `public.reconciliation_runs` | Financial Core / Reconciliador | `FORCE RLS` (4) | Auditoria contábil | Retenção histórica |
| `public.audit_events` | Financial Core (T1) | `FORCE RLS` (4) | Trilha de auditoria (WORM) | Permanente (`forbid_mutation`) |
| `public.revoked_tokens` | Financial Core / Auth | `FORCE RLS` (4) | Segurança / JTIs revogados | Até `expires_at` + janela operacional |
| `public.schema_migrations` | Migrator (`cmd/migrate`) | Sem RLS (`PUBLIC` revogado) | Controle de DDL + SHA-256 | Permanente |
| `presentation.demo_catalog_entries` | BFF Player / T4 Metadata | `FORCE RLS` (4) | Metadados experimentais (`is_catalog_v1=FALSE`) | Versionada; `CATALOG_V1` fora do banco |
| `presentation.asset_references` | BFF Player / T4 Assets | `FORCE RLS` (4) | Referências + SHA-256 (`relative_path` relativo) | Sem binários no PG (`ON DELETE RESTRICT`) |

---

## 3. Avaliação dos 9 Schemas Lógicos Propostos

- **Preservados sem movimentação disruptiva:** `public` mantém as 10 tabelas já consumidas por `sqlc`, `pgxpool` e pela suíte `TestHardened*`; `fc_sec` concentra `current_actor_role()`, `current_actor_id()` e `set_tx_context(text, text)`; `presentation` isola metadados experimentais e referências de assets (`000008`) sem contaminar `public` nem `CATALOG_V1`.
- **Evolução futura incremental (quando os serviços integrarem):** `identity` e `backoffice` absorvem as 24 tabelas PAM do SQLite de `apps/backoffice`; `simulation` persiste experimentos/rodadas de T2 e `catalog` metadados read-only versionados; `security`, `audit` e `analytics` podem organizar novas tabelas sem mover nem quebrar objetos legados de `public`.
