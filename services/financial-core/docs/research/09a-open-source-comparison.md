# Comparação Open Source — CORE_ZERO Mission 09A + 09A.1

Consolidação técnica da pesquisa da Mission 07C (`35` repositórios em `docs/research/07c/`) com a inspeção adicional de `5` repositórios (`apache/fineract`, `jackc/pgx`, `jepsen-io/jepsen`, `anishathalye/porcupine`, `uber-go/goleak`) para orientar as melhorias NextGen do Financial Core sem introduzir dependências não auditadas em runtime financeiro.

## 1. Inventário Adicional Auditado (Mission 09A)

| Repositório | Branch / SHA | Licença Verificada | Arquivo Inspecionado | Decisão no CORE_ZERO |
| --- | --- | --- | --- | --- |
| `apache/fineract` | `develop` (`2e66fbf3b5cdcd76e2e501647b13b36b9193653c`) | Apache-2.0 (`LICENSE_SOURCE`, `NOTICE_SOURCE`) | `JournalEntryRunningBalanceUpdateServiceImpl.java` | Referência conceitual de ledger contábil e recalculo assíncrono de running balances (Java/Spring não reutilizável diretamente; mantemos triggers e saldo atômico no Postgres). |
| `jackc/pgx` | `master` (`32af5d748f07820ff349733fd71b0bb066976137`) | MIT (`LICENSE`) | `batch.go` (`Batch`, `QueuedQuery`) | **Adotado diretamente**: `pgx.Batch` dentro de transação ACID única (`synchronous_commit=on`) para microbatching de lançamentos, outbox e auditoria. |
| `jepsen-io/jepsen` | `main` (`5c0819ec6aac4e5603b7e553f3fa2145148c6ea5`) | EPL-1.0 (`jepsen/project.clj:7-8`) | `jepsen/project.clj` | Referência de modelo de testes de falhas/partições (inspiração para cenários de injeção de falha PG/Redis e linearizabilidade). |
| `anishathalye/porcupine` | `master` (`97cd067defd99df172053ba7f4ca5bbae57fe446`) | MIT (`LICENSE.md`) | `porcupine.go`, `model.go` | **Adotado em testes (`_test.go`)**: verificação formal de linearizabilidade em históricos concorrentes do ledger. |
| `uber-go/goleak` | `master` (`b656bfda2fbf4f4964e1d9349840a72169224d88`) | MIT (`LICENSE`) | `leaks.go` (`VerifyNone`, `VerifyTestMain`) | **Adotado em testes (`_test.go`)**: detecção de goroutine leaks em workers do `HotLaneBatcher` e `OutboxRelay`. |

## 2. Análise Técnica por Área (07C + 09A)

### 2.1 Hot-Wallet Microbatching vs Actor/Queue (`tigerbeetle`, `pgx`, `fineract`)

- **TigerBeetle** (estudado na 01 e 07C): alcança altíssimo throughput agrupando transferências em lotes determinísticos com estado em memória e replicação por consenso. Não substituímos PostgreSQL como fonte de verdade, pois a arquitetura atual exige ACID relacional, triggers de partida dobrada e leitura imediata de saldo.
- **Apache Fineract**: separa gravação de journal entries e recálculo posterior de running balances; evita lock longo em algumas rotas, mas abre janela entre escrita contábil e saldo materializado — inaceitável para créditos em tempo real com risco de double spending.
- **jackc/pgx (`pgx.Batch`)**: permite enviar múltiplos comandos SQL numa única viagem de rede dentro da mesma transação `pgx.Tx`, reduzindo round-trips entre Go e Postgres enquanto preserva `synchronous_commit=on`.
- **Decisão**: implementar `HotLaneBatcher` opt-in com filas limitadas por carteira quente e commit único via `pgx.Batch`, bloqueando carteiras em ordem canônica por UUID e validando saldo/idempotência item a item sem abortar pares válidos do lote.

### 2.2 Outbox Claim-Publish-Mark (`watermill`, `river`)

- **Problema identificado em `internal/ledger/outbox.go`**: `DispatchOnce` mantinha uma transação aberta no PostgreSQL enquanto executava `r.publisher.Publish(...)`, segurando conexões do pool durante latência/falha de sink externo.
- **Solução adotada**: padrão em três etapas com lease + fencing token (`claim_id UUID`, `lease_expires_at TIMESTAMPTZ`):
  1. `TX1`: claim via `FOR UPDATE SKIP LOCKED` com geração de `claim_id` e janela `lease_expires_at`.
  2. Fora de qualquer transação DB: invocação do `Publisher`.
  3. `TX2`: marcação `PUBLISHED` ou `PENDING`/`DEAD_LETTER` condicional a `id = $1 AND claim_id = $2` (impede sobrescrita por worker zumbi).

### 2.3 Hardening HTTP e Contrato OpenAPI 3.1 (`schemathesis`, `huma`, `kin-openapi`)

- **Problema identificado**: payload contendo `\u0000` (caso `M8BVAf` do Schemathesis) ou surrogates UTF-16 desemparelhados passava pelo decode JSON e falhava dentro do PostgreSQL com SQLSTATE `22P05`/`22021` (vazando HTTP 500 ou erro tardio).
- **Decisão**: rejeição na borda HTTP (`rejectMalformedJSONText` + validação de strings, moeda e profundidade/tamanho de `metadata`), mapeamento defensivo de `22021`/`22P05`/`22P02` em `mapPgError` e atualização de `api/openapi.yaml` para semântica OpenAPI 3.1 sem `nullable: true`.

### 2.4 Verificação Formal e Vazamento de Concorrência (`porcupine`, `goleak`, `jepsen`)

- Apenas testes unitários de saldo não garantem ausência de anomalias sob concorrência extrema ou batching.
- Adotamos `porcupine` para validar linearizabilidade de históricos de débito/crédito concorrentes tanto no modo padrão quanto no `HotLaneBatcher`, e `goleak` para garantir drenagem limpa de goroutines após `Close(ctx)`.

### 2.5 Autenticação de Serviços e Least Privilege (`Terminal 2 integration`)

- Na integração com Terminal 2, `FINANCIAL_CORE_PAYOUT_API_KEY` utilizava chave com perfil administrativo amplo apenas para debitar `system:house` em `POST /v1/transfers`.
- Decisão: introduzir `RolePayoutService` restrito a `POST /v1/transfers` cujo débito seja exclusivamente `system:house` e crédito seja carteira `OwnerPlayer`, negando qualquer outra rota com `403`, além de suporte a múltiplos `kid` na verificação JWT antes de migração futura para `EdDSA`.
