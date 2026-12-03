# CORE_ZERO — Financial Core (Missão 01)

Núcleo financeiro transacional de alta integridade para laboratório privado de iGaming, operando **exclusivamente com créditos fictícios inteiros (`FCRED`, `int64`)**, sem valor monetário nem possibilidade de conversão em dinheiro.

> **Aviso de Escopo:** Este serviço usa **PostgreSQL 17 como única fonte de verdade** para saldos e lançamentos contábeis. O Redis é utilizado exclusivamente como cache não financeiro (*fail-open*). Não existem dois ledgers concorrentes nem endpoints administrativos de alteração direta de saldo.

---

## 1. Funcionalidades Implementadas

- **Ledger de Partidas Dobradas (`ledger_transactions`, `ledger_entries`):** Garantia física no PostgreSQL (`CONSTRAINT TRIGGER DEFERRABLE`) de $\sum \text{DEBIT} = \sum \text{CREDIT}$ e mínimo de 2 lançamentos por transação, além de bloqueio de `UPDATE`/`DELETE` por triggers de imutabilidade.
- **Carteiras Virtuais (`accounts`, `wallets`):** Saldo disponível (`available_balance`), saldo reservado (`reserved_balance`) e saldo liquidado (`posted_balance` gerado automaticamente), com `CHECK` físico proibindo saldo negativo em contas `PLAYER`.
- **Two-Phase Transfers (`wallet_reservations`):** Reserva de créditos, captura total ou parcial (devolvendo troco ao saldo disponível), cancelamento (*release*) e expiração automática de reservas vencidas (`FOR UPDATE SKIP LOCKED`).
- **Estornos Compensatórios:** Reversão imutável via transação `REVERSAL`, com proteção contra duplo estorno, contra estorno em cadeia (`REVERSAL` de `REVERSAL`) e contra saldo negativo em carteiras de jogadores.
- **Idempotência Persistente (`idempotency_keys`):** Chave obrigatória nas mutações (`Idempotency-Key`) com hash SHA-256 canônico do payload — replay idêntico retorna resposta original (`Idempotent-Replay: true`) e payload divergente retorna `409 Conflict`.
- **Transactional Outbox & Event Replay (`outbox_events`):** Publicação atômica na mesma transação ACID, relay com `FOR UPDATE SKIP LOCKED` e backoff exponencial com jitter criptográfico, além de `ReplayEvents` em ordem monotônica.
- **Reconciliação Contábil (`reconciliation_runs`):** Verificação em snapshot `REPEATABLE READ READ ONLY` checando 7 invariantes contábeis globais e por carteira.
- **Auditoria Imutável (`audit_events`):** Trilha append-only protegida contra alteração/exclusão, com ator autenticado, `trace_id` W3C e estados `before`/`after`.
- **Observabilidade OpenTelemetry:** 4 Golden Signals exportados em `/metrics` (Prometheus) + traces com propagação W3C.

---

## 2. Pré-requisitos e Execução Local

### Opção A — Local com `mise` (PostgreSQL 17 + Redis 8 sem Docker)

```bash
cd /home/curto-circuito/Documentos/DEV/core-zero-financial-core
mise trust
mise install
CORE_ZERO_CLIENT_API_KEY="lab-client-key" \
CORE_ZERO_ADMIN_API_KEY="lab-admin-key" \
make dev-local
```

### Opção B — Docker Compose

```bash
docker compose up -d --build
curl -s http://localhost:8080/readyz
```

---

## 3. Endpoints Principais (OpenAPI 3.1)

Especificação completa em [`api/openapi.yaml`](./api/openapi.yaml) e servida em `GET /openapi.yaml`.

| Papel | Método e Rota | Descrição |
|---|---|---|
| Público | `GET /healthz`, `GET /readyz`, `GET /openapi.yaml` | Saúde e contrato OpenAPI |
| `client` | `POST /v1/wallets` | Cria carteira de jogador (saldo zero) |
| `client` | `GET /v1/wallets/{wallet_id}`, `GET /v1/owners/{owner_id}/wallet` | Consulta saldos da carteira |
| `client` | `GET /v1/wallets/{wallet_id}/entries` | Histórico paginado por cursor |
| `client` | `POST /v1/transfers` | Transferência interna atômica |
| `client` | `POST /v1/reservations`, `/capture`, `/release`, `GET` | Ciclo Two-Phase Transfer |
| `client` | `GET /v1/transactions/{transaction_id}` | Consulta transação e partidas |
| `admin` | `POST /v1/grants` | Emite créditos fictícios (`DEBIT system:mint`) |
| `admin` | `POST /v1/transactions/{transaction_id}/reverse` | Estorno compensatório |
| `admin` | `POST /v1/reservations/expire` | Expira reservas vencidas |
| `admin` | `POST /v1/reconciliations`, `GET /v1/reconciliations*` | Reconciliação contábil |
| `admin` | `GET /v1/audit-events`, `GET /v1/outbox-events`, `GET /metrics` | Auditoria, outbox e métricas |

Autenticação obrigatória via header `X-API-Key` ou `Authorization: Bearer <chave>`.

---

## 4. Testes, Fuzzing, Segurança e Benchmarks

```bash
# Vet e suíte completa (unit + property + integração PostgreSQL 17/Redis 8 + concorrência 100/500/1.000/10.000)
mise exec -- go vet ./...
mise exec -- go test -race -count=1 ./...

# Fuzzing (domínio e HTTP)
make fuzz

# Benchmark completo (100 / 500 / 1.000 / 10.000 ops + reconciliação)
make bench
```

---

## 5. Documentação Técnica

- Pesquisa Técnica: [`docs/research/01-financial-core.md`](./docs/research/01-financial-core.md)
- Arquitetura e Diagramas: [`docs/architecture/architecture.md`](./docs/architecture/architecture.md)
- ADR-0001 (PostgreSQL vs TigerBeetle): [`docs/adr/0001-ledger-engine.md`](./docs/adr/0001-ledger-engine.md)
- Relatório de Benchmark: [`docs/benchmarks/01-financial-core-benchmark.md`](./docs/benchmarks/01-financial-core-benchmark.md)
- Relatório de Riscos Residuais: [`docs/risks/residual-risks.md`](./docs/risks/residual-risks.md)
- Relatório da Auditoria Independente: [`docs/audit/01-independent-pr-audit.md`](./docs/audit/01-independent-pr-audit.md)
