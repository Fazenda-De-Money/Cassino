# Plano de Upgrades — Terminal 1: Financial Core (`CORE_ZERO` Missão 07C)

Escopo exclusivo do repositório `/home/curto-circuito/Documentos/DEV/core-zero-financial-core`, mantendo PostgreSQL 17 como fonte de verdade, `synchronous_commit = on`, créditos `int64` (`FCRED`) e contrato público preservado até revisão explícita.

## 1. Oportunidades Identificadas
1. **Outbox Claim-Publish-Mark (`P0`)**: `OutboxRelay.DispatchOnce` segura uma transação `ReadCommitted` (`FOR UPDATE SKIP LOCKED`) durante todo o `Publish` síncrono (até 500 eventos × 5s).
2. **Hardening UTF-8/OpenAPI 3.1 (`P0`)**: PoC 2 (`schemathesis`) revelou `HTTP 500` (`ST101`, caso `M8BVAf`) em `POST /v1/wallets` com surrogates UTF-8/metadata extremo + `10` códigos `ST103` (`400`, `401`, `404`) não documentados em `api/openapi.yaml`.
3. **Auto-release de Reserva Expirada & Pruning de Idempotência (`P1`)**: `CaptureReservation` hoje retorna `ErrReservationExpired` sem liberar `reserved_balance`; `idempotency_keys` não tem limpeza periódica pós-TTL (`>7d`); `ExpireReservations` pode rodar em 1 CTE único.
4. **Hot Wallet Micro-Batching ACID Opt-In + Sharding de `system:house` (`P1/P3`)**: PoC 1 provou ganho de **`4,69x` (`474,45 -> 2227,28 ops/s`, `-78,7% p99`)** em lane quente única via micro-batching `batch=8, 2ms` preservando `synchronous_commit = on`; adicionalmente, `sortedUniqueUUIDs` ainda usa sort $O(N^2)$ e `system:house` é carteira singular.
5. **Rotação Multi-Chave (`kid`/`EdDSA`) no `auth.Verifier` & Decisão de Payout `win > bet` (`P1`)**: `internal/auth/token.go` suporta apenas segredo `HS256` único sem `kid`; e Terminal 2 precisa de regra segura para creditar prêmios acima do valor reservado sem abrir brecha BOLA.

## 2. Referências Específicas de Código
- **Baseline `CORE_ZERO`**: `internal/ledger/outbox.go:11-97`, `sql/queries/outbox.sql:16-23`, `internal/api/server.go` (`handleCreateWallet`, `writeDomainError`), `api/openapi.yaml:1,572-604`, `internal/ledger/service.go:559,860,1450`, `internal/auth/token.go:100`.
- **Upstreams estudados**: `openpay-platform` (`OutboxPublisher.java:33-99`, `V4__payment_outbox.sql`), `schemathesis` (`src/schemathesis/specs/openapi/adapter/v3_1.py`), `mkmbhs/ledger` (`postgres/holds.go`, `migrations/0005_retention.sql`), `tigerbeetle` (`src/state_machine.zig`) + `blnk` (`transaction_coalescing.go`), `svix-webhooks` (`core/security.rs:213-331`).

## 3. Soluções Propostas
1. Adicionar `claimed_at TIMESTAMPTZ` na tabela `outbox_events`; separar `ClaimOutboxBatch` (TX1 curta) -> `Publish` fora de TX -> `MarkPublished`/`MarkFailed` com predicado CAS `WHERE claimed_at = $2` (TX2 curta).
2. Rejeitar strings UTF-8 inválidas / bytes NUL / JSON aninhado extremo na borda HTTP (`decodeStrictJSON` + `utf8.ValidString`) com `400 Bad Request`; atualizar `api/openapi.yaml` para OAS 3.1 estrito (`type: ["string","null"]`) e respostas `400/401/403/404`.
3. Em `CaptureReservation`, se `!now.Before(ExpiresAt)`, liberar `reserved_balance` e comitar status `EXPIRED` antes de retornar `ErrReservationExpired`; consolidar `ExpireReservations` em um único CTE SQL; criar worker horário `PruneExpiredIdempotencyKeys` (`> 7d`).
4. Substituir `sortedUniqueUUIDs` por `slices.SortFunc`; particionar `system:house` em `system:house:0..N-1` (ou habilitar `HotLaneBatcher` opt-in com janela `2ms`, `batch=8` e pré-validação individual por pagador).
5. Estender `auth.Verifier` para mapear múltiplos segredos/`kid` e chaves públicas `EdDSA`; definir endpoint ou escopo específico para `service` creditar prêmios `system:house -> player` com referência obrigatória a uma `reservation_id` `CAPTURED`.

## 4. Ordem de Implementação
1. Hardening HTTP UTF-8 + conformidade OpenAPI 3.1 (`ST101`/`ST103`).
2. Refatoração `OutboxRelay` para Claim-Publish-Mark + CAS.
3. Auto-release em `CaptureReservation`, CTE único em `ExpireReservations` e worker de pruning `idempotency_keys`.
4. `slices.SortFunc` + particionamento `system:house` e `HotLaneBatcher` ACID (feature flag para hot accounts).
5. `kid`/rotação multi-chave em `internal/auth/token.go` + contrato de payout `win > bet` com Terminal 2.

## 5. Dependências
- Migrations sequenciais (`000003`, `000004`) e `sqlc generate`.
- Alinhamento prévio com Terminal 2 (Game Engine) para assinatura do fluxo `win > bet` e com Terminal 4 (Payments/Outbox) para o contrato final de entrega webhook/fila.

## 6. Testes Necessários
- `uvx schemathesis run http://.../openapi.yaml --checks all` (`0` falhas `ST101`/`ST103`).
- `toxiproxy` injetando `2s` de latência em sink do outbox validando zero retenção de locks/conexões no `pgxpool`.
- `go test -race`: captura concorrente na borda do `ExpiresAt`, pruning de idempotência mantendo lançamentos, `TestMicroBatch_PartialFailureIsolationAndIdempotency` e reconciliação `discrepancy_count == 0`.
- Regressão JWT com rotação simultânea de `kid-1` e `kid-2`.

## 7. Metas Mensuráveis
- **`schemathesis`**: `11` falhas -> **`0` falhas** (`ST101 = 0`, `ST103 = 0`).
- **`OutboxRelay` lock hold time**: de até `5s × 500` por lote -> **`< 5 ms` por TX1/TX2** (I/O 100% fora da transação).
- **Hot wallet throughput (1.000 concorrentes, `synchronous_commit = on`)**: de `474–554 ops/s` para **`>= 2.000 ops/s`** e **`p99 < 500 ms`** com micro-batching (`4,69x` medido na PoC 1), mantendo `discrepancy_count == 0`.

## 8. Sugestão de Fatiamento em Futuras PRs
- `PR-T01-013`: Hardening UTF-8/JSON + atualização OpenAPI 3.1 + check `schemathesis`.
- `PR-T01-014`: Migration `outbox_events.claimed_at` + refatoração Claim-Publish-Mark com CAS.
- `PR-T01-015`: Auto-release em `CaptureReservation`, CTE em `ExpireReservations` e pruning `idempotency_keys`.
- `PR-T01-016`: `HotLaneBatcher` opt-in (`batch=8`, `2ms`) + `slices.SortFunc` + sharding `system:house`.
- `PR-T01-017`: Rotação `kid`/`EdDSA` em `internal/auth` e endpoint/escopo de liquidação `payout` para Terminal 2.
