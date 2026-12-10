# 07 — Resultados do Soak Test Estendido (`600 s`, `6 VUs`)

- **Fonte:** `.cassino-infra-private-01-stack/evidence/extended-soak.json` (`2026-12-10T20:36:40Z`).
- **Escopo:** Somente rotas GET de leitura autorizadas em loopback (`http://127.0.0.1:4422` e proxy mTLS `https://127.0.0.1:4423`), com dados sintéticos e **zero operações monetárias**.
- **Condição de parada de segurança (`MemAvailable < 300 MB`):** Nunca acionada (`abortedSafety = false`, mínima observada `2.135 MB`).

## 1. Métricas HTTP (`k6 2.4.0`, `600,2 s`)

| Indicador | Valor Real Medido |
|---|---|
| Total de requisições | **`20.543`** (`34,22 req/s`) |
| Checks Player (`:4422`) | **`13.694 / 13.694` (`100%` HTTP `200`)** |
| Checks Backoffice mTLS (`:4423`) | **`6.849 / 6.849` (`100%` HTTP `200`)** |
| Taxa de falha (`http_req_failed`) | **`0,00%` (`0` falhas)** |
| Latência `min` / `p50` / `avg` | `2,39 ms` / `7,25 ms` / `8,08 ms` |
| Latência `p90` / `p95` / `p99` / `max` | `13,40 ms` / `15,61 ms` / `22,14 ms` / `52,15 ms` |

## 2. Telemetria de Recursos em `21` Amostras (`t=0..602 s`, passo `30 s`)

| Métrica Monitorada | `t = 0 s` | Pico / Mínimo | `t = 602 s` | Delta |
|---|---|---|---|---|
| `MemAvailable` do host | `3.464 MB` | Mín. `2.135 MB` | `2.767 MB` | `-697 MB` |
| Memória total da stack (`:4422/:4423`) | `560,81 MB` | — | `1.000,03 MB` | `+439,22 MB` |
| `CPU load 1m` (16 núcleos) | `1,04` | Máx. `2,43` | `1,21` | `+0,17` |
| Conexões PG `:15790` (`total` / `waitingLocks`) | `5 / 0` | Máx. `5 / 0` | `5 / 0` | `0 / 0` |
| `pam.db` / `pam.db-wal` | `569.344 B` / `4.120.032 B` | — | `577.536 B` / `4.120.032 B` | `+8.192 B` / `0 B` |
| `analytics.db` / `analytics.db-wal` | `0 B` / `0 B` | — | `0 B` / `0 B` | `0 B` / `0 B` |
| Logs acumulados (`$S/logs/`) | — | — | — | `+1.153.338 B` (`1,10 MB`) |

## 3. RSS e File Descriptors por Serviço

| Serviço (`$S`) | Delta RSS (`MB`) | Delta FDs (`/proc/<pid>/fd`) | Avaliação |
|---|---|---|---|
| `adminMtlsProxy` (`:4423`) | `+4,87` (`68,60 -> 73,47`) | `-5` | Estável, sem vazamento |
| `backofficeUpstream` (`:14423`) | `+156,53` (`232,65 -> 389,18`) | `-3` | Estabilizado após `t=452 s` |
| `player` (`:4422`) | `+280,68` (`183,95 -> 464,63`) | `-9` | Retenção de heap Next/V8 até `t=602 s`; aplicar `--max-old-space-size` no manifesto |
| `financialCore`, `gameEngine`, `postgres`, `redis`, `mailpit` | `-4,80` a `+3,10` | `0` | Completamente estáveis |

- **Conclusão factual:** Zero vazamento de conexões PostgreSQL, zero locks pendentes, zero crescimento de WAL e zero vazamento de file descriptors em 10 minutos contínuos. Recomenda-se explicitar limite `NODE_OPTIONS="--max-old-space-size=512"` nos processos `next start` em serviço gerenciado.
