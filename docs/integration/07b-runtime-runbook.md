# 07B — Runbook Operacional Loopback (`:8081` e `:8181`)

- **Missão:** `CORE_ZERO — MISSION 07B` (Terminal 2)
- **Scripts:** `scripts/t02/{start,stop,status,health,sim-start,sim-stop,sim-status,sim-health,services}.sh`

## 1. Política de Isolamento de Processos

1. Bind **exclusivo em loopback** (`127.0.0.1` / `localhost` / `[::1]`). `0.0.0.0` e interfaces externas são rejeitados no startup.
2. Scripts do `T2` controlam **apenas** PIDs gravados em `$T02_RUNTIME_DIR/game-engine.pid` e `$T02_RUNTIME_DIR/sim-report.pid`, conferindo `/proc/$PID/cmdline` antes de qualquer `kill`.
3. Processos de outros terminais (`:5432`, `:8080`, `:8082`, `:3000`, `:3002`) **nunca** são iniciados nem encerrados pelos scripts do `T2` — apenas inspecionados via `GET /healthz` e `GET /readyz`.

## 2. Subir e Inspecionar o Simulation Report Service (`:8181`)

```bash
cd /home/curto-circuito/Documentos/DEV/core-zero-t02-game-engine

# Sobe em 127.0.0.1:8181 (seeda experimento 10k rodadas se pasta estiver vazia)
./scripts/t02/sim-start.sh

# Verifica PID, /healthz e /readyz
./scripts/t02/sim-status.sh

# Audita cabeçalhos X-Core-Zero-* e payloads de /healthz, /readyz, /v1/models, /v1/simulations e /v1/fixtures
./scripts/t02/sim-health.sh

# Encerra apenas o processo sim-report-server registrado em .runtime-t02/sim-report.pid
./scripts/t02/sim-stop.sh
```

## 3. Subir e Inspecionar o Game Engine (`:8081`)

Pré-condição: Financial Core ativo em `http://127.0.0.1:8080` e credenciais configuradas no shell atual (nunca comitar segredos):

```bash
export FINANCIAL_CORE_API_KEY="<chave-cliente-fc>"
export GAME_ENGINE_ADMIN_KEY="<chave-admin-t2>"
export GAME_ENGINE_TOKEN_SECRET="<segredo-hs256-min-32-bytes>"
export GAME_ENGINE_REQUIRE_JTI="true"

./scripts/t02/start.sh
./scripts/t02/status.sh
./scripts/t02/health.sh
./scripts/t02/stop.sh
```

## 4. Gerenciamento Unificado e Diagnóstico Rápido

```bash
./scripts/t02/services.sh status    # Status de :8081, :8181 e sonda readonly de :8080
./scripts/t02/services.sh health    # Probes completos de :8081, :8181 e :8080
./scripts/t02/services.sh start-sim # Sobe apenas :8181
./scripts/t02/services.sh stop-sim  # Para apenas :8181
```

## 5. Separação Estrita: Testes `LIVE` vs `FIXTURE / UNIT` (`scripts/t02/test-integration-07b.sh`)

Execute a suíte completa `07B`:

```bash
./scripts/t02/test-integration-07b.sh
```

| Seção | Tipo de Execução | O que valida na prática |
| --- | --- | --- |
| **SECTION A** | **Fixtures, Mocks & Clean Install** (`SYNTHETIC_FIXTURE`) | Verificação SHA-256 do `.tgz`, instalação em projeto limpo `/tmp/cz-sdk-consumer-*`, `validate-consumer-lab.sh` (tsc, `24/24` testes TS, Python `jsonschema`, AJV strict, `10/10` contratos congelados), `integration-lab.ts` em modo offline e `go test -race -count=1 ./...` |
| **SECTION B** | **Serviços Reais Loopback** (`LIVE_READ_ONLY` + `:8080` ativo) | Sonda `/healthz` e `/readyz` de `127.0.0.1:8080`; sobe processos temporários isolados (`127.0.0.1:18181` e `127.0.0.1:18081`); valida rejeição cruzada em `:8080`, `nbf`/`jti`/revogação/`iss`/`scope`/BOLA em `:18081`, proveniência `LIVE_READ_ONLY` + `SYNTHETIC_FIXTURE` + `/v1/verify` em `:18181`, e encerra limpando portas/PIDs |

## 6. Solução de Problemas Comuns

1. **`:8081/readyz` retorna `503 financial_core: down`:** confirme se `http://127.0.0.1:8080/healthz` responde `200`; consulte o owner do `T1` caso `:8080` esteja parado.
2. **`:8081` falha no `start.sh` com erro JWT:** confira tamanho `>= 32` bytes em `GAME_ENGINE_TOKEN_SECRET` e audience estrita `core-zero-game-engine`.
3. **`:8181/v1/simulations` retorna `X-Core-Zero-Data-Source: UNAVAILABLE`:** nenhum relatório `.json` existe em `$SIM_REPORTS_DIR/experiments`; inicie via `sim-start.sh` para popular `exp-07b-local-seed`.
