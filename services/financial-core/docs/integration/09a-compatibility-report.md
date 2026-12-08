# Relatório de Compatibilidade, Resiliência e Chaos (09A + 09A.1)

## 1. Matriz de Compatibilidade com Terminais 2, 3 e 4

| Consumidor / Terminal | Contrato Existente Preservado | Evolução NextGen Compatível | Observações de Migração |
| --- | --- | --- | --- |
| **Terminal 2 (Game Engine)** | `/v1/owners/{owner_id}/wallet`, `/v1/reservations`, `/capture`, `/release`, `/v1/transfers`, `AdminAPIKey` para payout | `CORE_ZERO_PAYOUT_API_KEY` (`RolePayoutService`) restrita a `POST /v1/transfers` (`system:house -> PLAYER`) | Migração gradual sem quebra: `AdminAPIKey` segue aceito enquanto T2 atualiza sua credencial de payout. |
| **Terminal 3 (Backoffice)** | `/v1/reconciliations`, `/v1/audit-events`, `/v1/outbox-events`, `/v1/grants`, `/v1/wallets` com `AdminAPIKey` | Rejeição explícita (`400`) de `\u0000` e surrogates desemparelhados na borda HTTP | Nenhuma quebra para payloads UTF-8 válidos (inclusive acentuação pt-BR testada). |
| **Terminal 4 (Security / PAM / Payments)** | JWT `HS256` (`iss=core-zero-pam`, `aud=core-zero-financial-core`) e `CORE_ZERO_TOKEN_SECRET` | `CORE_ZERO_TOKEN_KEYS` (`kid1=...,kid2=...`) + `ADR-0002` com caminho EdDSA | Tokens legados sem `kid` seguem aceitos quando `CORE_ZERO_TOKEN_SECRET` estiver definido. |

## 2. Análise Arquitetural: Redis Fail-Open vs Fail-Closed

- **Escopo real do Redis no CORE_ZERO:** cache não financeiro de metadados imutáveis de carteira (`wallet:meta:<wallet_id>` em `internal/cache/redis.go`), **nunca** saldos, locks financeiros ou chaves de idempotência.
- **Por que Fail-Open é seguro aqui:** na indisponibilidade do Redis, o Financial Core consulta diretamente o PostgreSQL (`available_balance`, `reserved_balance`, `wallets.status`, `idempotency_keys`) mantendo 100% da consistência ACID (`synchronous_commit=on`), enquanto `/readyz` reporta `200` com `"redis":"degraded"`.
- **Quando Fail-Closed seria obrigatório:** apenas se Redis fosse promovido a store de bloqueios distribuídos autoritativo ou revogação síncrona de tokens — o que não ocorre nesta arquitetura.

## 3. Resultados Observados de Chaos (Injeção TCP em PG 17 / Redis 8 Efêmeros)

Execução: `scripts/nextgen/chaos-toxiproxy.sh` (`TestChaosResilience_TCPFaultInjection` com `-race`, `3.236s`, proxy TCP `127.0.0.1:0`):

1. **Queda total do Redis (`SetReject(true)` + `DropActiveConns()`):** `/readyz` respondeu `200` com `redis=degraded` (`374 ms`), e `POST /v1/transfers` completou com `201` (`7 ms`).
2. **Spike de latência no PostgreSQL (`40 ms` por pacote TCP):** `POST /v1/transfers` completou com `201` (`814 ms`) sem corrupção.
3. **Desconexão abrupta do PostgreSQL + Retry Idempotente:** requisição durante corte retornou `500` (`0 ms`); após restauração do link, o retry com o mesmo `Idempotency-Key` retornou `201` (`13 ms`) com débito único (`saldo final=650`).
4. **Reconciliação final pós-chaos:** `RunReconciliation` retornou `Status=PASSED` e `DiscrepancyCount=0`.
