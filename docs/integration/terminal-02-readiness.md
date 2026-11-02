# Readiness de Integração Local — Terminal 2 (Game Engine & RNG, Missão 07B)

- **Worktree autorizada:** `/home/curto-circuito/Documentos/DEV/core-zero-t02-game-engine`
- **Branch recomendada:** `docs/t02-pr-021-readiness-and-audit-07b` (sucessora direta da série linear `PR-T02-001`..`PR-T02-021` sobre `b41235f`)
- **Commit base da auditoria 07B:** ver histórico linear após `afe7863` (ponta atual em `docs/t02-pr-021-readiness-and-audit-07b`)
- **OpenAPI 3.1.0 atual:** [api/game-engine-openapi.yaml](../../api/game-engine-openapi.yaml) (`GET /openapi.yaml`)
- **Endpoint local exclusivo:** `http://127.0.0.1:8081` (bind loopback obrigatório; hosts não-loopback são recusados)

## 1. Dependências Locais e Portas

| Serviço | Papel | Endereço Local | Relação com Terminal 2 |
| --- | --- | --- | --- |
| **Terminal 1 (Financial Core + PG17)** | Fonte única contábil e reservas | `http://127.0.0.1:8080` | Obrigatório (`/readyz` falha em `503` sem fallback em memória) |
| **Terminal 2 (Game Engine & RNG)** | Modelos, CSPRNG/WAL, API de rodadas | `http://127.0.0.1:8081` | Este serviço (`cmd/game-engine-server`) |
| **Terminal 3 (PAM & Back-office)** | Emissão HS256 JWT / UI operacional | `http://127.0.0.1:3000` | Consome/emite JWT HS256 compatível (`iss=core-zero-pam`) |
| **Terminal 4 (Payments Simulator)** | Faucet/pagamentos simulados | `http://127.0.0.1:8082` (proposta) | Sem acoplamento direto em runtime com Game Engine |

## 2. Variáveis de Ambiente Obrigatórias e Opcionais (Sem Segredos)

Obrigatórias (fail-closed na subida):
- `FINANCIAL_CORE_URL`: ex. `http://127.0.0.1:8080`
- `FINANCIAL_CORE_API_KEY`: chave de serviço do Financial Core (`role=service`)
- `GAME_ENGINE_ADMIN_KEY`: chave administrativa local para `/v1/recovery/*` e `/metrics`

Opcionais recomendadas para integração segura:
- `HTTP_ADDR`: padrão `127.0.0.1:8081`
- `DATA_DIR`: padrão `./data/game-engine` (`seeds.wal.jsonl`, `rounds.wal.jsonl`, `audit.jsonl`, permissões `0700`/`0600`)
- `FINANCIAL_CORE_PAYOUT_API_KEY`: chave exclusiva autorizada pelo Financial Core para debitar `system:house` em `POST /v1/transfers`
- `FINANCIAL_CORE_HOUSE_OWNER_ID`: padrão `system:house`
- `FINANCIAL_CORE_CURRENCY`: padrão `FCRED`
- `CORE_ZERO_TOKEN_SECRET`, `CORE_ZERO_TOKEN_ISSUER` (`core-zero-pam`), `CORE_ZERO_TOKEN_AUDIENCE` (`core-zero-financial-core`)
- `GAME_ENGINE_REQUIRE_PLAYER_JWT`: `"true"` para exigir `Authorization: Bearer <HS256>` com `sub == player_id`
- `GAME_ENGINE_SEED_WAL_KEY_HEX`: chave hexadecimal de 64 chars (32 bytes) para criptografia AES-256-GCM em repouso no `SeedWALStore`
- `RUN_RECOVERY_ON_STARTUP`: `"true"` (padrão)

## 3. Comandos Exclusivos do Terminal 2 (`scripts/t02/`)

- **Inicializar:** `./scripts/t02/start.sh` (grava PID em `.runtime-t02/game-engine.pid`, log em `.runtime-t02/game-engine.log`)
- **Status / Health:** `./scripts/t02/status.sh` e `./scripts/t02/health.sh` (`/healthz` + `/readyz` verificando Financial Core + descritores WAL locais)
- **Encerrar:** `./scripts/t02/stop.sh` (valida `/proc/$PID/cmdline` == `game-engine-server`; nunca afeta T1, T3 ou T4)
- **Suíte completa local:** `./scripts/t02/test.sh` (`go vet`, `go test -race -count=1 ./...`, `pytest`, `python -O -m pytest`, `./scripts/t02/security-scan.sh`)

## 4. Contratos de Autenticação e Financeiro

- **Autenticação no Game Engine:**
  - `POST /v1/sessions` e `POST /v1/rounds`: `X-Session-Token` (em `/v1/rounds`) + validação opcional/estrita `Authorization: Bearer <HS256>` (`sub == player_id`, `role == "player"`).
  - `GET /v1/rounds/{round_id}` e `/result`: `X-Admin-Key` ou (`X-Session-Token` + `X-Session-ID` com checagem anti-BOLA + verificação JWT quando ativo).
  - `GET /v1/recovery/status`, `POST /v1/recovery/run`, `GET /metrics`: exigem `X-Admin-Key`.
- **Propagação para Financial Core:**
  - Cabeçalho `X-Actor-ID` **removido completamente**.
  - Chamadas de jogador (`getWalletByOwner`, `Reserve`, `Capture`, `Release`) propagam `Authorization: Bearer <JWT>` quando presente no contexto da requisição; lookup de `system:house` e recovery pós-expiração usam `APIKey` (`service`), e `POST /v1/transfers` usa `PayoutAPIKey`.
- **Reconciliação e Sagas:** `RecoverPendingRounds` inspeciona `GetReservation` antes de compensar/liquidar; rodadas sorteadas (`Outcome != nil`) jamais são re-sorteadas ou canceladas.

## 5. Testes Reproduzíveis e Limitações Declaradas

- **Testes integrados reais com PG17 + Financial Core compilado:** `mise exec -- go test -race -count=1 -v ./internal/integration/...` (`TestIntegration_LiveFinancialCoreAndPG17` e `TestIntegration_ServiceAuthHS256TwoUsersAndPG17`). Requer `initdb`, `pg_ctl`, `createdb` (PG17) e `../core-zero-financial-core`.
- **Estabilidade / Leaks:** `mise exec -- go test -race -count=1 -v ./internal/httpapi -run TestStability_` (goroutines, `/proc/self/fd`, expiração de sessão, `MaxInFlight` e baixa cardinalidade em `/metrics`).
- **Limitações:** `codeql` CLI não disponível localmente; `auth.SessionRegistry` reside em memória (tokens de sessão HTTP expiram no restart, porém `RecoverPendingRounds` e `SeedWALStore` preservam continuidade de recovery e nonces em disco).

## 6. Inventário de Arquivos Compartilhados Alterados (Terminais 2 vs 4 / 3)

- **Comparação direta entre branches (`git diff --name-only b41235f..HEAD`):**
  - Sobreposição **T2 vs T3 (`core-zero-t03-backoffice`):** `0` arquivos.
  - Sobreposição **T2 vs T4 (`core-zero-t04-payments`):** apenas [AGENTS.md](../../AGENTS.md) (adição não-destrutiva da seção local do Terminal 2) e [.gitignore](../../.gitignore) (regras locais de artefatos/WAL).
- **Reconciliação histórica de auditorias (`02-pr-audit.md` vs `independent-pr-audit-report.md` na branch base):** documentada em [docs/integration/terminal-02-audit-overlap.md](./terminal-02-audit-overlap.md) cobrindo `internal/ledger/ledger.go`, `internal/engine/engine.go` e regras `.semgrep/`. Nenhum merge ou alteração em branches de outros terminais foi realizado.
