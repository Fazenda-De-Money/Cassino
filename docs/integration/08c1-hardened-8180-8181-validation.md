# Validação Complementar Somente-Leitura — Financial Core `:8180` + Simulation Report `:8181`

- **Data:** 2026-12-04
- **Branch / PR:** `feat/t03-92-hardened-8180-8181-readonly-validation` (`PR-T03-092`)
- **Handoffs consultados:** `core-zero-t01-nextgen/docs/integration/07a-hardened-core-handoff.md` · `core-zero-t02-game-engine/docs/integration/07b-studio-readonly-handoff.md` · `core-zero-t02-game-engine/docs/integration/07b-sdk-distribution.md`
- **Serviços sob teste:** Financial Core Endurecido `http://127.0.0.1:8180` (`PostgreSQL :5436 cz_fc_runtime`, `Redis :6380`) · Simulation Report Service `http://127.0.0.1:8181` (`GAME_ENGINE_BASE_URL=""`, zero `:8080`)
- **Evidência JSON:** [`hardened-8180-8181-evidence.json`](./hardened-8180-8181-evidence.json)

## 1. Proveniência e Contratos Validados

| Consulta Somente-Leitura | Endpoint BFF `:3402` | Origem / Cabeçalho | Resultado Verificado |
| --- | --- | --- | --- |
| Saúde dos serviços | `GET /api/services/health` | `:8180` + `:8181` | `financial_core_http = ONLINE` (`http://127.0.0.1:8180`), `sim_report_http = ONLINE` (`http://127.0.0.1:8181`), zero `:8080` |
| Catálogo matemático | `GET /api/catalog` | `:8181/v1/models` (`LIVE_SIM_REPORT`) | `4` modelos congelados (`coinflip`, `dice`, `roulette_eu`, `slots_3x1`) |
| Distribuição teórica | `GET /api/models/roulette_eu/distribution` | `LIVE_READ_ONLY` | CDF e paytable racional carregadas de `:8181` |
| Relatórios de simulação | `GET /api/simulations` · `/api/simulations/exp-07b-local-seed` · `/export?format=csv` | `LIVE_READ_ONLY` | Experimento `exp-07b-local-seed` (`40.000` rodadas) renderizado e exportado sem mascarar fixture |
| Fixtures autorizadas | `GET /api/fixtures` | `X-Core-Zero-Data-Source: SYNTHETIC_FIXTURE` | `15` fixtures retornadas explicitamente como `SYNTHETIC_FIXTURE` (`UNAVAILABLE` se offline) |
| Verificação independente | `POST /api/verify` | `X-Core-Zero-Data-Source: LIVE_READ_ONLY` | Chamada determinística contra `:8181/v1/verify` falhando de forma fechada (`valid=false`, `seed_commitment_match=false`) |
| Carteira e Extrato FCRED | `GET /api/wallet` · `GET /api/history` | `LIVE_FINANCIAL_CORE` (`:3410 -> :8180` HS256 `aud=core-zero-financial-core`, `jti`, `scopes`) | `wallet.status = CONNECTED`, `ledger.status = CONNECTED`, `roundsStatus = AVAILABLE` (`2` rodadas sintéticas PAM) |

## 2. Segurança, Isolamento e Ausência de Vazamento

- **Zero segredos no navegador:** auditoria automática de headers/respostas JSON, `document.cookie`, `localStorage`, `sessionStorage` e DOM confirmou `0` ocorrências de `Bearer eyJ...`, `CORE_ZERO_TOKEN_SECRET`, `FC_07A_RUNTIME_PASS`, `PAM_INTERNAL_BFF_SECRET`, `X-API-Key` ou `server_seed_hex`; `cz_player_access` e cookies administrativos permanecem `HttpOnly` e host-only.
- **Palcos vs Estúdio:** `/simulation` exibe `LIVE_READ_ONLY` para `exp-07b-local-seed` vindo de `:8181`, enquanto `/simulation/roulette_eu` mantém `DATA_SOURCE = SYNTHETIC_FIXTURE` no palco WebGL, sem apresentar fixture como medição viva.
- **Backoffice isolado (`:3410`):** login MFA TOTP ativo (`op_admin_02`), card Financial Core `ONLINE` em `http://127.0.0.1:8180` (`HS256_JWT`, `PG: up`, `Redis: up`).
- **Checks:** `apps/player` (`lint`, `typecheck`, `24/24` Vitest `87/87`, `build` `50` rotas), Playwright [`hardened-readonly-integration-08c1.spec.ts`](../../apps/player/tests/e2e/hardened-readonly-integration-08c1.spec.ts) (`1/1 passed`), Semgrep duplo (`0` findings em `302` arquivos).
