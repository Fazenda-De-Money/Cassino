# PoCs 2 e 3 — Chaos Sem Docker (`toxiproxy`), Contrato (`schemathesis`) e Standard Webhooks (Missão 07C)

Resultados medidos localmente no Linux Mint sem uso de Docker Daemon e sem interferência no runtime ativo (`127.0.0.1:8080`/`5432`/`6379`).

## 1. PoC 2A — Chaos Engineering TCP Local com `Shopify/toxiproxy`

- **Fonte**: compilação direta de `upstream/security/toxiproxy` (`49299d883852`, `MIT`) com `GOTOOLCHAIN=auto go build ./cmd/server` (`go1.27.0` requerido em `toxiproxy/go.mod`) -> binário isolado `experiments/chaos-contract-qa/bin/toxiproxy-server`.
- **Topologia efêmera**: portas loopback aleatórias (`core-zero` -> `pg_proxy -> PG17`, `core-zero` -> `redis_proxy -> Redis 8`). Arquivo de evidência: `benchmarks/poc2-toxiproxy-chaos.txt`.

| Etapa Chaos | Comando / Toxic Injetado | Resultado Observado | Veredito |
|---|---|---|---|
| Baseline | Proxies saudáveis | `/readyz` -> `200` (`redis: up`, `0.6 ms`); `POST /v1/wallets` -> `201` (`4.8 ms`) | **PASS** |
| Latência no Postgres | `latency` (`250 ms ± 20 ms`, stream `downstream`) em `pg_proxy` | `POST /v1/wallets` -> `201` (`2028.0 ms`, ~8 queries sequenciais dentro do fluxo) | **PASS** (evidencia oportunidade de reduzir round-trips) |
| Queda total do Redis | `enabled: false` em `redis_proxy` | `/readyz` -> `200` (`postgres: up`, `redis: degraded`, `403.5 ms`); `POST /v1/wallets` -> `201` (`408.0 ms`) | **PASS** (confirma fail-open real sem afetar mutações ACID) |
| Recuperação do Redis | `enabled: true` em `redis_proxy` | `/readyz` -> `200` (`redis: up`) em **`1.4 ms`** | **PASS** |

## 2. PoC 2B — Contract Testing & Stateful Fuzzing com `schemathesis` Sem Docker

- **Execução**: `uvx schemathesis` (`v4.34.4`, `MIT`) contra `/openapi.yaml` da instância efêmera (`21/21` operações selecionadas, `916` casos gerados em `4.87 s`, seed `189511571381317846936317926055057244195`). Evidência: `benchmarks/poc2-schemathesis.txt`.
- **Resultados reais descobertos (expostos para correção futura no T1)**:
  - **`ST101 Server error: 1`** (caso `M8BVAf`): `POST /v1/wallets` retornou **`HTTP 500 Internal Server Error`** ao receber `owner_id`/`currency` com surrogates UTF-8 inválidos e `metadata` com números fora de escala (`postgres` rejeitou encoding na borda de persistência em vez de retornar `400`).
  - **`ST103 Undocumented status code: 10`**:
    - `GET /v1/owners/{owner_id}/wallet` retornou `401` (só documentava `200, 404`).
    - `GET /v1/{wallets,reservations,transactions,reconciliations}/{id}` retornaram `400` para UUID inválido (só documentavam `200, 404`).
    - `GET /v1/wallets/{wallet_id}/entries` retornou `400` para `cursor` negativo (`-9223372036854775808`).
    - `POST /v1/reservations/{id}/release` e `POST /v1/transactions/{id}/reverse` retornaram `400` (`idempotency key is required`) não listado nos seus blocos OpenAPI.
    - `POST /v1/reservations` stateful recebeu `404` (`wallet not found`) em UUID inexistente não declarado na rota.
  - **Viabilidade operacional**: execução nativa 100% compatível com Linux Mint (`exit_code=1` pelas divergências reais do contrato, `0` crashes da ferramenta).

## 3. PoC 3 — Standard Webhooks HMAC-SHA256 + Rotação Multi-Segredo + Inbox Idempotente

- **Implementação própria (clean-room, baseada no padrão aberto `svix/svix-webhooks`, `MIT`)**: `experiments/standard-webhooks-inbox/{webhook.go,webhook_test.go}`. Evidência: `benchmarks/poc3-standard-webhooks.txt`.
- **Comportamento validado (`go test -race -v ./...` -> PASS)**:
  - Assinatura `v1,<base64>` sobre `{msg_id}.{timestamp}.{payload}`; validação em tempo constante (`subtle.ConstantTimeCompare`) aceitando conjunto `[newKey, oldKey]` durante rotação zero-downtime.
  - Rejeição de payload adulterado (`ErrInvalidSignature`) e timestamp expirado `> 5m` (`ErrInvalidTimestamp`).
  - `InboxDeduplicator.RecordOnce` sob 32 goroutines concorrentes para mesmo `webhook-id`: `1` aceito, `31` deduplicados (`ErrDuplicateEvent`), `0` races.
- **Benchmark (`AMD Ryzen 7 5700G`, Go `1.26.11`)**:
  - `BenchmarkSignAndVerify/Sign-16`: **`7613 ns/op`**, `752 B/op`, `11 allocs/op`
  - `BenchmarkSignAndVerify/Verify-16`: **`9256 ns/op`**, `672 B/op`, `10 allocs/op`
