# Classificação e Remediação de Segurança Residual (`CORE_ZERO` — Missão `07A`)

- **Escopo:** os `18` apontamentos preexistentes do `gosec` herdados antes da `06A`, somados ao `1` alerta sintático introduzido na `06A` (`19` total antes da remediação em `PR-T01-047`, commit `63afdd4`).
- **Exceção histórica Git preservada:** o commit `f678278` (`538` linhas, anterior à `06A`) permanece intacto no histórico conforme proibição estrita de `rebase`/`squash`/rewriting.

## 1. Inventário Completo dos 19 Apontamentos `gosec` (`06A` -> `07A`)

| # | Arquivo : Linha (Pré-`07A`) | Categoria / CWE | Risco | Evidência / Diagnóstico | Classificação | Ação (`63afdd4`) ou Justificativa |
|---:|---|---|---|---|---|---|
| 1 | `internal/ledger/tx.go:36` | `G115` (`CWE-190`) | Médio | Cast `int64(v % uint64(max))` no jitter | **Verdadeiro Positivo** | Substituído por `crypto/rand.Int(rand.Reader, big.NewInt(max))` (`Int64()` sem cast inseguro) |
| 2 | `internal/ledger/tx.go:233` | `G115` (`CWE-190`) | Baixo | Cast `int32(statusCode)` para `ResponseStatus` | **Verdadeiro Positivo** | Parâmetro `statusCode` alterado para `int32` na raiz (`executeIdempotentWithPreCheck`) |
| 3 | `internal/ledger/service.go:1397` (`1455`) | `G115` (`CWE-190`) | Baixo | Cast `int32(len(items)) > limit` | **Verdadeiro Positivo** | Comparação invertida para `len(items) > int(limit)` (zero truncamento) |
| 4 | `internal/ledger/reconciliation.go:165` | `G115` (`CWE-190`) | Médio | Cast `int32(len(discrepancies))` | **Verdadeiro Positivo** | Contagem saturada em `int32` com teto `math.MaxInt32` sem cast `int -> int32` |
| 5 | `internal/auth/scopes.go:29` | `G101` (`CWE-798`) | Nenhum | Constante pública `ScopeAdminTokenRevoke = "admin:token:revoke"` | **Falso Positivo** | Identificador simbólico de scope RBAC/OAuth sem segredo/credencial |
| 6 | `internal/testutil/env.go:147` | `G204` (`CWE-78`) | Nenhum | `exec.Command("pg_ctl", "-D", pgData, "-m", "immediate", "-w", "stop")` | **Falso Positivo** | Código apenas de teste local; `pgData` provém de `os.MkdirTemp` interno, sem input de usuário |
| 7 | `internal/testutil/env.go:142` | `G204` (`CWE-78`) | Nenhum | `exec.CommandContext(ctx, "pg_ctl", "-D", pgData, "-l", pgLog, "-w", "start")` | **Falso Positivo** | Subprocesso PG17 local em diretório temporário controlado por `StartEnv` |
| 8 | `internal/testutil/env.go:118-124` | `G204` (`CWE-78`) | Nenhum | `exec.CommandContext(ctx, "initdb", "-D", pgData, ...)` | **Falso Positivo** | Binário fixo `initdb` e flags estáticas (`--auth=trust`) em testutil |
| 9 | `internal/testutil/env.go:167-173` | `G204` (`CWE-78`) | Nenhum | `exec.Command("redis-server", "--port", strconv.Itoa(rPort), ...)` | **Falso Positivo** | Porta efêmera gerada por `freePort()` e loopback `127.0.0.1` |
| 10 | `internal/testutil/env.go:151` | `G204` (`CWE-78`) | Nenhum | `exec.CommandContext(ctx, "createdb", "-h", "127.0.0.1", "-p", strconv.Itoa(pgPort), ...)` | **Falso Positivo** | Alvo fixo `127.0.0.1` e DB fixo `"corezero"` em testutil |
| 11 | `internal/testutil/env.go:131` | `G304` (`CWE-22`) | Baixo | `os.OpenFile(pgConf, ...)` usando path montado | **Verdadeiro Positivo** | Migrado para `os.OpenRoot(pgData)` + `pgRoot.OpenFile("postgresql.conf", ...)` |
| 12 | `cmd/profile/main.go:275` | `G304` (`CWE-22`) | Médio | `os.Create(path)` aceitando flag `-out` sem confinement | **Verdadeiro Positivo** | Migrado `writeProfile` e `cpu.pprof` para `*os.Root` (`os.OpenRoot(*outDir)`) |
| 13 | `internal/testutil/env.go:131` | `G302` (`CWE-276`) | Baixo | Abertura de `postgresql.conf` com `0o644` | **Verdadeiro Positivo** | Permissão restrita para `0o600` via `pgRoot.OpenFile` |
| 14 | `internal/testutil/env.go:164` | `G301` (`CWE-276`) | Baixo | `os.MkdirAll(rDir, 0o755)` | **Verdadeiro Positivo** | Permissão restrita para `0o750` |
| 15 | `internal/testutil/env.go:114` | `G301` (`CWE-276`) | Baixo | `os.MkdirAll(pgSock, 0o755)` | **Verdadeiro Positivo** | Permissão restrita para `0o750` |
| 16 | `cmd/profile/main.go:66` | `G301` (`CWE-276`) | Baixo | `os.MkdirAll(*outDir, 0o755)` | **Verdadeiro Positivo** | Permissão restrita para `0o750` |
| 17 | `cmd/batchbench/main.go:150` | `G301` (`CWE-276`) | Baixo | `os.MkdirAll(filepath.Dir(*outPath), 0o755)` | **Verdadeiro Positivo** | Permissão restrita para `0o750` |
| 18 | `cmd/profile/main.go:137` | `G306` (`CWE-276`) | Baixo | `os.WriteFile(..., b, 0o644)` | **Verdadeiro Positivo** | Substituído por `outRoot.WriteFile("summary.json", b, 0o600)` |
| 19 | `cmd/batchbench/main.go:157` | `G306` (`CWE-276`) | Baixo | `os.WriteFile(*outPath, raw, 0o644)` | **Verdadeiro Positivo** | Permissão restrita para `0o600` |

## 2. Resultado Comparativo do Scanner (`gosec`)

- **Antes (`PR-T01-046`):** `41` arquivos (`12,170` linhas), `4` `#nosec`, **`19` issues**.
- **Depois (`PR-T01-047`, `63afdd4`):** `41` arquivos (`12,185` linhas), `4` `#nosec` pré-existentes (zero supressões novas), **`6` issues** (exclusivamente os `6` falsos positivos verificados: `#5` + `#6`–`#10`).
- **Scanners complementares:** `go vet ./...` (`0` alertas), `govulncheck ./...` (`No vulnerabilities found`), `semgrep --offline` (`0` findings), `codeql` CLI indisponível neste host (`MISSING`).
