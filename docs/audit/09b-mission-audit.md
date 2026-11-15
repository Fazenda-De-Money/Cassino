# Auditoria Independente — Missões 09B + 09B.1 (TERMINAL 2)

- **Estado final:** `APPROVED_WITH_LIMITATIONS`
- **Limitação explícita:** CLI `codeql` ausente neste host local/offline (`UNAVAILABLE` no `scripts/t02/security-scan.sh`). Nenhuma declaração de certificação formal é feita; aprovação estatística não equivale a certificação criptográfica de RNG.

## 1. Escopo Auditado

1. **Mathematical SDK, Blind Math e Purity Gate (`internal/mathsdk`, `internal/model`):** contratos imutáveis para `coinflip`, `dice`, `roulette_eu`, `slots_3x1`; `SanitizeGameIntent` rejeitando campos operacionais/autoritários; `VerifyModelPurity` + `CheckSourcePurity` (AST + `os.OpenRoot`). Documentado que SHA-256 prova integridade de configuração e não substitui prova formal.
2. **RNG Fail-Closed e Gestão de Chaves (`internal/rng`):** prevenção de overflow de `nonce` (`ErrNonceExhausted`), rejeição de chave AES-256-GCM totalmente zerada (`ErrSeedWALWeakKey`), zeroização em memória de `encKey` no `Close()`, nenhuma alternativa para RNG fraco nem resultado inventado, e preservação do gate `NO_DETRNG`. Chaves e sementes permanecem fora do repositório, bundles, fixtures e logs; gestão em runtime via `GAME_ENGINE_SEED_WAL_KEY_HEX` (KMS/secret manager/envelope externo recomendado antes de eventual saída do modo local).
3. **Versionamento e Recuperação WAL (`internal/model/versioning.go`, `internal/engine`):** `GetPinned` valida `model_version` exata + `SpecDigest` em tempo constante antes de liquidar rodadas recuperadas, garantindo zero reinterpretação de rodadas históricas quando versões novas são registradas.
4. **PlayerView e `STRIP_SECRETS` (`internal/view`, `internal/httpapi`):** DTOs construídos exclusivamente por allowlist (`PlayerRoundView`, `AdminRoundView`, `PublicModelView`, `VerificationMetadataView`, `SessionPublicView`) + rota aditiva `GET /v1/rounds/{round_id}/player-view` sem alterar contratos estáveis em `:8081`.
5. **SessionRegistry (`internal/auth/session.go`, `internal/httpapi`):** avaliada a retenção em memória com invalidação no restart — decisão mantida como intencional e segura pois o PAM (Terminal 3) é a única autoridade de identidade, não há persistência de tokens em texto puro e o recovery de rodadas (`RoundStore` + `SeedWALStore`) é independente. Adicionados `SessionPolicy`, `IdleTTL`, `RevokeSession`, `RevokeByAdmin`, `RevokePlayerSessions`, `Stats()` e `DELETE /v1/sessions/{session_id}`.
6. **Simulation Studio, Cross-Language e Simulation Report Service (`sim/`, `cmd/sim-report-server`, `contracts/`):** simulação progressiva de `44.400.000` amostras (`594 ms`, teto `512 MiB`, `2` workers), paridade exata Go/Python (16 vetores + 4 digests + 7 casos negativos, incluindo escaping JSON compatível com `encoding/json`), serviço read-only em `127.0.0.1:8181` (CORS restrito a `127.0.0.1:3002`, bloqueio de `0.0.0.0`) e contratos JSON Schema para Terminal 3.
7. **Licenças e Proveniência:** zero cópia literal de terceiros; `go.mod` mantido com zero dependências externas (`testing/quick` stdlib); `hypothesis==6.170.27` (MPL-2.0) restrito a dependência `dev` em `sim/pyproject.toml`; `numba`, `flatbuffers`, `arrow` e `pgregory/rapid` descartados com justificativa em [`09b-math-sdk-comparison.md`](../research/09b-math-sdk-comparison.md).
8. **Performance:** redução de `38.160 ns/op · 98 allocs/op` para `22.821 ns/op · 54 allocs/op` (`InMemory`, `-40,2%` / `-44,9%`) e `15.436 ns/op` (`Parallel`, `-50,9%`), sem comprometer CSPRNG, audit chain ou integridade (`09b-performance-report.md`).

## 2. Achados Identificados e Corrigidos na Auditoria

| ID | Severidade | Arquivo / Linha Original | Causa Raiz e Correção | Verificação Pós-Correção |
| --- | --- | --- | --- | --- |
| `AUD-09B-01` | Alta (`G703`) | `internal/simservice/service.go:264` | `os.Lstat(fullPath)` fora de `os.OpenRoot`; corrigido para `root.Lstat(fileName)` dentro do `OpenRoot` | `gosec`: 0 achados; `go test -race ./internal/simservice`: PASS |
| `AUD-09B-02` | Média (`G705`) | `internal/simservice/service.go:284,313` | `w.Write(raw)` direto com bytes de arquivo; substituído por parse/re-encode estruturado (`json`, `csv`, `jsonl`) | `gosec`: 0 achados; testes HTTP export/GET PASS |
| `AUD-09B-03` | Baixa (`G706`) | `cmd/sim-report-server/main.go:64` | `log.Printf` com `*addr` não canonizado; substituído por `CanonicalLoopbackAddr` + `observability.NewRedactedJSONLogger` | `gosec`: 0 achados |
| `AUD-09B-04` | Baixa (`G602`) | `internal/ledger/ledger.go:255,267` | Indexação `staged[idx]` com `idx := -1` após otimização; substituída por slice na stack e ponteiro `*accVal` | `gosec`: 0 achados; `go test -race ./internal/ledger`: PASS |
| `AUD-09B-05` | Média (Paridade) | `sim/simulator/cross_verify.py` | Divergência no `SpecDigest` do `dice` devido ao escape HTML (`\u003e`/`\u003c`) padrão de `encoding/json.Marshal` no Go; alinhado | `pytest tests/test_cross_language.py`: PASS (16 vetores + 4 digests) |

## 3. Evidências Executadas

- `mise exec -- go vet ./...`: PASS
- `mise exec -- go test -race -count=1 ./...`: **14/14** pacotes com testes aprovados (incluindo `internal/integration`)
- `cd sim && uv run pytest -v` e `uv run python -O -m pytest -v`: **15/15** aprovados em ambos os modos
- `./scripts/t02/security-scan.sh`: `NO_DETRNG: OK`, `govulncheck: 0`, `gosec: 0`, `semgrep: 0` (`41` alvos), `bandit: 0` (`1333` linhas), `codeql: UNAVAILABLE`
- Smoke test live `cmd/sim-report-server` em `127.0.0.1:8181`: `/healthz`, `/readyz`, `/v1/models`, `/v1/models/slots_3x1/distribution`, `/v1/simulations`, `/v1/simulations/mission-09b-progressive/export?format=csv` e `/openapi.yaml` (`200 OK`, servidor encerrado após teste)
- Restrições locais confirmadas: `REMOTE_PUSH_COUNT = 0`, `REMOTE_PR_COUNT = 0`, `REMOTE_DEPLOY_COUNT = 0`
