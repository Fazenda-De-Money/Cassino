# Relatório Final de Auditoria Local — CORE_ZERO Mission 06C (Terminal 2)

- **Worktree:** `/home/curto-circuito/Documentos/DEV/core-zero-t02-game-engine`
- **Escopo:** Motor de jogos experimental, RNG (`crypto/rand` + `HMAC-SHA256`), modelos matemáticos versionados, máquina de estados/WAL, saga recovery, servidor HTTP local `127.0.0.1:8081`, observabilidade, integração viva com `core-zero-financial-core` + PG17 e simulador Monte Carlo.
- **Política:** `LOCAL_ONLY = TRUE`, `REMOTE_PUBLICATION_ALLOWED = FALSE`, `REMOTE_DEPLOYMENT_ALLOWED = FALSE`, `REAL_MONEY_ENABLED = FALSE`.
- **Estado final da auditoria:** `APPROVED_WITH_LIMITATIONS`

## 1. Contratos, Fonte Única Financeira e Achados de Integração

| ID | Severidade | Arquivo e linha | Causa raiz | Impacto | Evidência / Correção | Resultado |
| --- | --- | --- | --- | --- | --- | --- |
| `INT-06C-01` | Alta (`P1`) | `internal/wallet/mission01_http.go` (pré-06C) | Cliente antigo usava `/v1/wallets/by-owner/{id}` sem header `X-API-Key` e sem `/readyz` | Falha 404/401 ao conectar ao `core-zero-financial-core` real | Alinhado em `PR-T02-003` para `GET /v1/owners/{owner_id}/wallet?currency=...`, `X-API-Key`, `/readyz` e `GetReservation`; contrato validado em PG17 real (`PR-T02-011`) | Corrigido e verificado |
| `INT-06C-02` | Alta (`P1`) | `../core-zero-financial-core/internal/ledger/service.go:1328` | `POST /v1/transfers` debitando `OwnerSystem` (`system:house`) exige `actor.Type == "admin"` | Chave `ClientAPIKey` recebe `403 Forbidden` em payouts positivos da casa | Testado explicitamente em `financial_core_live_test.go` (403 confirmado); `cmd/game-engine-server/main.go` documenta uso da chave autorizada e falha fechado se ausente | Mitigado e validado |
| `INT-06C-03` | Média (`P1`) | `internal/wallet/runtime_policy.go` | Necessidade de impedir fallback silencioso para `ledger.Ledger` em produção | Divergência financeira entre motor local e Financial Core real | `BuildRuntimeAdapter(ModeFinancialCore, ...)` rejeita ausência de URL/API key (`ErrFallbackForbidden`); `/readyz` retorna `503` quando FC cai | Verificado em teste ao vivo |
| `AUTH-06C-01` | Média (`P1`) | `internal/auth/session.go`, `internal/httpapi/handlers.go` | Vínculo entre `sessionID` do `SessionRegistry` e `CryptoProvider` + proteção BOLA | Risco de sessão desenraizada ou leitura cross-player de rodadas | Adicionado `CreateSessionWithID`; rotas exigem `X-Session-Token` (com `player_id` forçado pela sessão) ou `X-Admin-Key`; BOLA retorna `403` | Verificado em `server_test.go` |
| `REC-06C-01` | Alta (`P0`) | `internal/engine/engine.go`, `round.go` | Falha pós-`OUTCOME_GENERATED` ou resposta perdida no `Settle` | Risco de re-sorteio ou duplo pagamento | `RecoverPendingRounds` consulta `GetReservation` antes de agir; `CanRecordTransition` impede `OUTCOME -> CANCELLED`; cenários `A-J` + proxy real verificam zero re-draw e zero duplo payout | Verificado em `PR-T02-010` e `PR-T02-011` |

## 2. Isolamento de `detrng` e RNG Criptográfico

- Comando executado: `go list -deps ./cmd/engine-cli ./cmd/game-engine-server ./internal/engine ./internal/httpapi | grep detrng` -> **0 ocorrências** (`NO_DETRNG_OK`).
- Apenas `cmd/test-vectors/main.go` e testes unitários de determinismo importam `internal/rng/detrng`.

## 3. Resultados dos Testes Executados (pós última edição de código)

- **`mise exec -- go vet ./...`:** aprovado (`exit 0`).
- **`mise exec -- go test -race -count=1 ./...`:** **11/11** pacotes com testes aprovados (`audit`, `auth`, `engine`, `httpapi`, `integration`, `ledger`, `model`, `observability`, `rng`, `verifier`, `wallet`).
- **Integração viva Financial Core + PostgreSQL 17 (`internal/integration`):** `PASS` em `3.684s` (ACL 401/403, 4 modelos, rotate+verify, crash recovery via proxy reverso + restart WAL, `POST /v1/reconciliations` `PASSED` com `discrepancy_count=0`, queda do FC -> `/readyz 503` sem fallback, `p50=13.38ms`, `p95=18.23ms`, `p99=27.33ms`, `69.77 RPS`).
- **Carga local `k6` (`load/game-engine-smoke.js`, 5 VUs x 8s contra `127.0.0.1:8081` + FC + PG17):** `993` iterações completas, `1013` reqs (`126.12 req/s`), `0.00%` falhas, `http_req_duration p95=30.71ms`, reconciliação PG17 pós-carga `PASSED` (`discrepancy_count=0`).
- **`cd sim && uv run pytest -v`:** **5/5** testes aprovados em `1.08s`.

## 4. Scanners Estáticos e Limitações Declaradas

- **Semgrep offline (`core-zero-rules.yml`, regras JS/TS):** executado com `--metrics=off` em `load/game-engine-smoke.js` (`1` arquivo, `0` achados) e `internal/ cmd/ api/` (`0` alvos JS/TS correspondentes). Regra local Go offline em `cmd/ internal/` (`25` arquivos): apenas `cmd/test-vectors/main.go` importa `detrng` (esperado); `0` usos de `math/rand`, `InsecureSkipVerify` ou bind `0.0.0.0`.
- **Bandit (`uvx bandit -r sim/simulator`, 633 linhas Python):** `0` High, `0` Medium, `1` Low (`B101:assert_used` em `sim/simulator/models.py:241` para narrowing de tipo em código de simulação científica).
- **Limitações honestas para aprovação (`APPROVED_WITH_LIMITATIONS`):** `codeql`, `govulncheck` e `gosec` **não estão instalados** neste ambiente offline (`ABSENT`), não tendo sido executados. Nenhuma alteração foi publicada remotamente (`REMOTE_PUSH_COUNT = 0`).
