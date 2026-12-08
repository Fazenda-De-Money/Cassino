# ADR-0001 — Escolha do Motor de Ledger: PostgreSQL 17 vs TigerBeetle

- **Status:** Aceito
- **Data:** 2026-12-03
- **Contexto:** `CORE_ZERO` — Missão 01 (Financial Core, créditos fictícios `FCRED`)

---

## 1. Contexto e Requisitos

O núcleo financeiro precisa garantir contabilidade de partidas dobradas, imutabilidade de lançamentos, reservas em duas fases (*Two-Phase Transfers*), idempotência persistente, Transactional Outbox, auditoria integral, zero saldos negativos de jogadores e reconciliação rápida. Além disso, **é proibido manter dois ledgers concorrentes como fonte de verdade para o mesmo saldo**.

---

## 2. Opções Avaliadas

### Opção A — PostgreSQL 17 como Única Fonte de Verdade (Escolhida)
- **Prós:**
  - Transação ACID única cobrindo `idempotency_keys`, `wallet_reservations`, `wallets`, `ledger_transactions`, `ledger_entries`, `outbox_events` e `audit_events` — elimina *dual writes* entre ledger e metadados/outbox.
  - Triggers físicos no banco (`forbid_mutation`, `enforce_same_xact_entry`, `verify_ledger_transaction_balanced` `DEFERRABLE`) garantem invariantes mesmo contra SQL ad-hoc.
  - Ecossistema maduro (`pgx/v5`, `sqlc`, snapshots `REPEATABLE READ READ ONLY` para reconciliação em `34 ms` sobre `13.378` transações).
- **Contras:**
  - Saturação por lock de linha única (*hot account*) medida em benchmark real: `~333–365 ops/s` com `synchronous_commit = on` e p99 chegando a `2.714 ms` sob 1.000 escritores simultâneos na mesma linha.

### Opção B — TigerBeetle desde o Dia 1
- **Prós:**
  - Máquina de estados single-threaded em Zig com VSR e `io_uring`, batched API (até 8.190 transferências/lote) e suporte nativo a Two-Phase Transfers (`pending` / `post` / `void` / `timeout`).
  - Throughput ordens de grandeza superior em *hot accounts*.
- **Contras:**
  - Não armazena payloads JSON ricos (`metadata`, `audit_events`, `idempotency_keys.response_body`, `outbox_events`), exigindo um segundo banco (PostgreSQL) para API/auditoria/outbox — o que introduz coordenação distribuída entre dois sistemas de persistência logo na Fase 1.
  - Complexidade operacional adicional (cluster VSR de 3/5 réplicas com disco dedicado e `io_uring`) antes de haver demanda real de > 350 ops/s por conta quente.

---

## 3. Decisão

Adotamos **PostgreSQL 17 como única fonte de verdade** para toda a Fase 1 do `CORE_ZERO`, aplicando:
1. Locking pessimista ordenado por UUID (`ORDER BY id ASC FOR UPDATE`) em `READ COMMITTED` para evitar deadlocks (`0` deadlocks observados no benchmark).
2. Modelagem explícita de reservas em duas fases (`wallet_reservations`) inspirada no TigerBeetle.
3. Reconciliação contábil isolada em `REPEATABLE READ READ ONLY`.
4. Proibição absoluta de manter saldos autoritativos duplicados fora do PostgreSQL (Redis guarda apenas metadados não financeiros *fail-open*).

---

## 4. Gatilhos Quantitativos de Migração para TigerBeetle

A migração do motor de saldo para **TigerBeetle** deverá ser executada quando **qualquer** critério abaixo for atingido em produção sustentada:
1. Contenção sustentada em conta quente (`system:house` ou carteira única) acima de **250 ops/s** com p99 > **200 ms** após *sharding* lógico de contas da casa (ex.: `system:house:shard-0..N`).
2. Volume agregado de transferências ultrapassando **2.500 ops/s** contínuos com `synchronous_commit = on`.
3. Crescimento de *bloat* / *vacuum* em `wallets` degradando latência de leitura/escrita.

### Regra de Migração Sem Dual Source-of-Truth
Caso o TigerBeetle venha a ser adotado no futuro, **não** haverá dois ledgers concorrentes para o mesmo saldo:
1. Congelar janela por moeda/tenant ou saldo inicial via *cutover* de abertura de saldo (*opening balance migration*).
2. Transferir a autoridade de saldos e lançamentos exclusivamente para o TigerBeetle, mantendo o PostgreSQL apenas como projeção assíncrona read-only (via CDC/outbox) e armazenamento de metadados não autoritativos.
