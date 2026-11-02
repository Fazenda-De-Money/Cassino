# Relatório Final de Auditoria Independente — CORE_ZERO Mission 07B (Terminal 2)

- **Worktree:** `/home/curto-circuito/Documentos/DEV/core-zero-t02-game-engine`
- **Escopo:** Confiabilidade, segurança estática/em repouso, durabilidade WAL, compatibilidade JWT HS256 com Financial Core, observabilidade, estabilidade sem vazamentos e scripts operacionais do Terminal 2.
- **Política:** `LOCAL_ONLY = TRUE`, `REMOTE_PUBLICATION_ALLOWED = FALSE`, `REMOTE_DEPLOYMENT_ALLOWED = FALSE`, `REAL_MONEY_ENABLED = FALSE`.
- **Classificação final:** `APPROVED_WITH_LIMITATIONS`

## 1. Cobertura de Scanners e Ferramentas Estáticas

| Ferramenta | Escopo Efetivamente Analisado | Achados Iniciais | Correção / Disposição Final | Resultado Atual |
| --- | --- | --- | --- | --- |
| **`go vet ./...`** | Todos os pacotes Go | `0` | — | Aprovado |
| **`govulncheck ./...`** | Grafo de símbolos alcançáveis Go + stdlib | `0` | Instalado localmente sem `sudo` | `No vulnerabilities found.` |
| **`gosec ./...`** | `27` arquivos Go (`7340` linhas) | `17` (`4` G115, `5` G301/G306, `7` G304, `1` G602) | Corrigidos na raiz: bounds check (`G115`), `0750`/`0600` CLI (`G301`/`G306`), `os.OpenRoot` (`G304`), bitmask `uint64` (`G602`). Apenas `2` `#nosec G302` documentados para `os.Chmod(dir, 0o700)` (`rng/store.go`, `engine/round.go` — diretório exige bit `+x`) | `0 issues` (`Nosec: 2` justificados) |
| **Semgrep offline (`.semgrep/t02-security-rules.yml`)** | `32` alvos reais (`26` Go em `internal/`+`cmd/`, `5` Python em `sim/simulator/`+`sim/tests/`, `1` JS em `load/`) | `2` (`X-Actor-ID` em `mission01_http.go:398`, `assert` em `models.py:241`) | Corrigidos em `PR-T02-014` e `PR-T02-018`; regra Python corrigida para sintaxe `from random import $X` | `0 findings` (`32/32` alvos) |
| **Bandit (`sim/simulator`)** | `636` linhas Python | `1` Low (`B101:assert_used` em `models.py:241`) | Substituído por `if reel_counts is None: raise RuntimeError(...)` + validação `chunk_size <= 0`; testado sob `python -O` | `0 issues` (`0 High/Medium/Low`) |
| **`go list -deps` (`detrng`)** | `engine-cli`, `game-engine-server`, `internal/engine`, `internal/httpapi` | `0` | Somente `cmd/test-vectors` e testes de RNG importam `detrng` | `OK: NO_DETRNG` |
| **CodeQL CLI** | Host local offline | — | Binário `codeql` ausente localmente (`ABSENT`); mantido explícito em `security-scan.sh` | Não executado (limitação declarada) |

## 2. Segurança de Armazenamento, Durabilidade e Recovery

- **`SeedWALStore` (`internal/rng/store.go`):** reforço `0700` no diretório e `0600` no arquivo, bloqueio anti-symlink via `os.Lstat`, acesso restrito via `os.OpenRoot`, limpeza de `.tmp` órfão na inicialização, `dir.Sync()` após criação/truncamento/rename, criptografia opcional **AES-256-GCM** em repouso (`enc:v1:...` com AAD `seed_id|session_id|server_seed_hash`, fail-closed se chave faltar ou divergir) e `CompactWAL()` preservando monotonicidade de nonces e `SeedRevealed`. Regras de `.gitignore` impedem commit de arquivos `.wal`, `.wal.jsonl`, `audit.jsonl` e `data/`.
- **`RoundStore` (`internal/engine/round.go`):** `Compact()` corrigido para sincronizar e fechar `.tmp` **antes** de fechar `s.walFile`, evitando deixar o descritor nulo em falhas intermediárias; `os.OpenRoot`, anti-symlink, `HealthCheck()` e matriz de recuperação `A-J` verificada sob `-race` (`restart_recovery_matrix_test.go`, incluindo `J`: sessão expirada no `SessionRegistry` durante recuperação).

## 3. Autenticação HS256 entre Serviços e Estabilidade de Runtime

- **Compatibilidade com Financial Core (`PR-T02-018`):** `internal/auth/jwt.go` implementa validação HS256 idêntica (`iss=core-zero-pam`, `aud=core-zero-financial-core`, `skew=30s`, `alg==HS256` estrito). `Mission01HTTPAdapter` removeu `X-Actor-ID`, separou `PayoutAPIKey` exclusivamente para `POST /v1/transfers`, propaga `Authorization: Bearer <JWT>` do jogador (mantendo `APIKey` para `system:house` e `GetReservation`) e limitou `walletIDCache` (`10_000` entradas).
- **Teste integrado ao vivo (`internal/integration/auth_isolation_live_test.go`):** validado contra PG17 + `core-zero-financial-core` com dois jogadores (`player-alice` e `player-bob`), bloqueio cross-player `403`, JWT expirado/adulterado `401`, `ClientAPIKey` bloqueado `403` em `system:house`, recovery e reconciliação PG17 `PASSED` (`discrepancy_count=0`).
- **Estabilidade (`PR-T02-020`):** `stability_test.go` confirma zero vazamento de goroutines, `/proc/self/fd` estável, poda automática de sessões expiradas (`StartPruner`), backpressure `503 server_busy` em `MaxInFlight` saturado e colapso de rotas desconhecidas em `"__other__"` no `/metrics`.

## 4. Verificação Executada (pós última alteração de código)

- `./scripts/t02/test.sh` (com `go vet`, `go test -race -count=1 ./...` — **11/11** pacotes aprovados incluindo PG17 ao vivo, `pytest` **6/6** + `python -O -m pytest` **6/6**, `govulncheck`, `gosec`, `semgrep` e `bandit`): `exit 0`.
- **Limitações para aprovação (`APPROVED_WITH_LIMITATIONS`):** `codeql` CLI não está instalado neste host offline. Nenhuma publicação remota foi realizada (`REMOTE_PUSH_COUNT = 0`).
