# Auditoria de Autorização Financeira e Performance (`CORE_ZERO` Missão 06A)

Auditor responsável: Terminal 1 (Financial Core — escopo exclusivo `/home/curto-circuito/Documentos/DEV/core-zero-financial-core`).
Escopo auditado: commits incrementais sobre `feat/mission-01-financial-core` (`c798462`) até `feat/t01-pr-007-tests-benchmarks-audit`.

## 1. Endurecimento de Segurança e Autorização Financeira (BOLA / IDOR)

### Achados identificados e corrigidos durante a Missão 06A

| ID | Severidade | Arquivo | Causa Raiz | Correção e Evidência |
|---|---|---|---|---|
| `T01-SEC-001` | `P1 — High` | `internal/api/server.go`, `internal/ledger/service.go` | Autenticação original diferenciava apenas API Key `client` vs `admin` e lia `X-Actor-ID` do cliente sem validar propriedade (`owner_id`) em carteiras, transferências, reservas e históricos (risco clássico de BOLA/IDOR quando o PAM emite tokens por jogador). | Adicionado verificador estrito HS256 (`internal/auth/token.go`) exigindo `alg=HS256`, `iss`, `aud`, `sub`, `role` e expiração com `constant-time compare`. `actorFromRequest` deriva exclusivamente do `Principal` verificado e ignora `X-Actor-ID`. `authorizeOwner` e `*ForActor` aplicam isolamento estrito `owner_id == sub` para `role=player`. Coberto por `TestVerifyHS256AndCanAccessOwner` e `TestBOLA_IDOR_And_PAM_Token_Enforcement`. |
| `T01-SEC-002` | `P1 — High` | `internal/ledger/service.go` | Em `Transfer`, `Reserve`, `CaptureReservation` e `ReleaseReservation`, a verificação inicial ocorria dentro da função passada a `executeIdempotent`. Caso um jogador B descobrisse ou repetisse uma `Idempotency-Key` + payload idênticos usados anteriormente pelo jogador A, o replay idempotente poderia retornar o recibo já concluído do jogador A antes de executar o corpo da transação. | Adicionada checagem pré-idempotência (`GetWalletForActor` / `authorizeReservationSource`) para atores `player` antes de adquirir lock ou consultar `idempotency_keys`, mantendo as verificações internas como defesa em profundidade. Coberto em `bola_regression_test.go` (`replay_idem_transfer_from_A` e `replay_capture_resv_A` -> `403 Forbidden`). |
| `T01-SEC-003` | `P2 — Medium` | `cmd/core-zero/main.go`, `docker-compose.yml` | Bind padrão `":8080"` expunha a porta fora da interface loopback em máquinas multi-interface e não havia guarda explícita contra exposição acidental de `pprof`. | Alterado bind padrão para `"127.0.0.1:8080"`, adicionado bind loopback em `docker-compose.yml` e guarda `net.SplitHostPort` em `PPROF_ADDR` restringindo estritamente a `127.0.0.1`, `localhost` ou `::1`. |

## 2. Verificações Automatizadas Executadas

| Verificação | Escopo / Comando | Resultado |
|---|---|---|
| Análise estática Go | `mise exec -- go vet ./...` | **PASS** (0 alertas) |
| Testes unitários e integração com Race Detector | `mise exec -- go test -race -count=1 ./...` | **PASS** (`internal/api` `4.423s`, `internal/auth` `1.013s`, `internal/domain` `1.022s`, `internal/ledger` `18.385s`) |
| Fuzzing contábil (`ValidateBalancedEntries`) | `go test -fuzz=FuzzValidateBalancedEntries -fuzztime=5s ./internal/domain` | **PASS** (`765.802` execs, 0 falhas) |
| Fuzzing idempotência (`CanonicalRequestHash`) | `go test -fuzz=FuzzCanonicalRequestHash -fuzztime=5s ./internal/domain` | **PASS** (`753.339` execs, 0 falhas) |
| Fuzzing JWT HS256 (`VerifyToken`) | `go test -fuzz=FuzzVerifyToken -fuzztime=5s ./internal/auth` | **PASS** (`1.123.222` execs, 0 falhas) |
| Fuzzing HTTP (`HTTPTransferPayload`) | `go test -fuzz=FuzzHTTPTransferPayload -fuzztime=5s ./internal/api` | **PASS** (`59.453` execs, 0 falhas) |
| SAST multi-linguagem | `semgrep scan --config p/golang --config p/security-audit --config p/owasp-top-ten --config p/docker --no-git-ignore --metrics=off` | **0 findings** (173 regras em 73 arquivos) |
| Scan de vulnerabilidades Go | `govulncheck ./...` | **0 vulnerabilidades afetando o código** (1 símbolo não chamado em módulo dependente) |
| Runtime localhost + Carga `k6` + Reconciliação | `scripts/local/start.sh` + `k6 run scripts/bench/k6-wallet-load.js` + `POST /v1/reconciliations` | **PASS** (`9557/9557` checks OK, `0.00%` erros, `discrepancy_count = 0`) |

## 3. Governança Git e Política Local-Only

- Todos os commits seguem granularidade funcional abaixo do teto de 500 linhas (`git diff --cached --stat --numstat --check`).
- Nenhuma ação remota foi executada (`git push`, PR remoto ou deploy = `0`), preservando todas as branches individuais sem squash ou reescrita de histórico.
- Limitações de ambiente permanecem transparentemente registradas: **Docker daemon** e **CodeQL CLI** não estão instalados neste host local, motivo pelo qual a containerização (`Dockerfile`/`docker-compose.yml`) foi validada apenas por parsing YAML e Semgrep (`p/docker`), não por build/execução de container Docker.

## 4. Veredito Final

**`APPROVED_WITH_LIMITATIONS`** — Todas as invariantes financeiras, isolamento BOLA/IDOR, testes `-race`, fuzzers, Semgrep (`0 findings`), `govulncheck` (`0` vulnerabilidades afetando o código), benchmark comparativo com `synchronous_commit = on` e carga HTTP `k6` em `127.0.0.1:8080` foram verificados e aprovados localmente; a limitação única refere-se à ausência local do Docker daemon e CodeQL CLI para execução de containers e análise CodeQL nesta estação.
