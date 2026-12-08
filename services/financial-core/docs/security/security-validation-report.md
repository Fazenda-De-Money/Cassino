# Relatório de Validação de Segurança e Dupla Auditoria (`CORE_ZERO` — Missão `05B`)

- **Worktree / Branch base:** `core-zero-t01-nextgen`, partindo de `feat/t01-pr-030-final-cross-contract-acceptance` (`654793f`).
- **Preservação do ambiente estável:** PostgreSQL `:5432`, Redis `:6379` e Financial Core `:8080` permaneceram inalterados (`healthz={"status":"ok"}`, `readyz={"postgres":"up","redis":"up","status":"ready"}`).

## 1. Resumo dos Critérios de Aceite (Seção 9)

| Critério Exigido | Evidência Executável no Laboratório | Resultado |
| --- | --- | --- |
| `Player A` não lê dados de `Player B` | `TestPlayerACannotReadOrAlterPlayerB`, `TestRLSMatrixAll8Identities` | `PASS` (`0` linhas) |
| `Player A` não altera dados de `Player B` | `UPDATE` (`0` linhas) + `INSERT` forjado (`42501`) | `PASS` |
| Contexto ausente resulta em negação | `TestMissingContextDeniesAccess` (`WithAnonymousTx`) | `PASS` (`0` linhas / `42501`) |
| Alteração de `owner_id` é rejeitada | `REVOKE UPDATE (owner_id)` + trigger `guard_immutable_owner` | `PASS` (`42501`) |
| Alteração de `role` é rejeitada | `TestOwnerIDAndRoleTamperingRejected` + `admin_set_account_role` | `PASS` (`42501`) |
| Contexto não vaza pelo pool | `TestPoolNoContextLeakageSingleConn`, `TestPoolConcurrentAlternationNoLeakage`, `TestSessionSetVsSetLocalContrast` | `PASS` (`16` goroutines, `-race`) |
| Player não possui escrita no ledger | `TestNoDirectLedgerWriteAndImmutability` + `REVOKE` + trigger | `PASS` (`42501` / `55000`) |
| Sessões administrativas independentes | `TestHostIsolationVsPortCookieSharing` (`player.localhost` × `admin.localhost`, MFA, revogação, step-up, CSRF, CORS, rate limit) | `PASS` |
| Backup/restore mantém RLS | `lab_lifecycle.sh backup` + `restore-verify` + `TestBackupAndRestorePreservesRLS` | `PASS` (`8` tabelas `FORCE RLS`) |

## 2. Resultados da Dupla Auditoria (Seção 10)

### 2.1 Primeira Revisão — Segurança, Autorização e Estática

| Ferramenta / Revisão | Versão / Escopo | Comando Executado | Resultado Final |
| --- | --- | --- | --- |
| `semgrep` (`--offline`) | `1.188.0` (`core-zero-rules.yml` + `semgrep-security-lab.yml`) | `uvx --offline semgrep --metrics=off --no-git-ignore --config ... security-lab/` | `0` findings (`5` regras Go/multilang em `6` alvos; SQL validado via testes PG17) |
| `gosec` | `dev` (`3` arquivos, `915` linhas) | `mise x -- gosec -fmt=text ./security-lab/...` | `0` issues (`2` `#nosec G124` justificados para CSRF double-submit e HTTP loopback) |
| `go vet` | Go `1.26.11` | `mise x -- go vet ./security-lab/...` | `0` alertas |
| `govulncheck` | `v1.10.0` (DB `2026-11-24`) | `mise x -- govulncheck ./security-lab/...` | `No vulnerabilities found` |
| `codeql` | CLI ausente no host | `command -v codeql` | **Indisponível** (`MISSING`; apenas queries em `core-zero-research/upstream/security/codeql`) |

### 2.2 Segunda Revisão — Integridade, Concorrência, Migrations e Falhas

1. **`go test -race -count=1 -v ./security-lab/...`:** `13/13` testes passaram em `1.760s` (`TestRLSMatrixAll8Identities`, `TestPlayerACannotReadOrAlterPlayerB`, `TestMissingContextDeniesAccess`, `TestOwnerIDAndRoleTamperingRejected`, `TestNoDirectLedgerWriteAndImmutability`, `TestForceRLSAndDatabaseHardening`, `TestPoolNoContextLeakageSingleConn`, `TestPoolConcurrentAlternationNoLeakage`, `TestSessionSetVsSetLocalContrast`, `TestBackupAndRestorePreservesRLS`, `TestHostIsolationVsPortCookieSharing`, `TestCookieAttributesForceSecureAndHostOnly`, `TestAPISecurityAll13VectorsAndProhibitedAdminOps`).
2. **Regressão Financial Core:** `mise x -- go test -race ./internal/auth/... ./internal/domain/...` (`PASS`).
3. **Backup & Restore:** `corezero_sec_lab.dump` (`sha256: 3071af5a...`) restaurado em `corezero_sec_lab_restored` com `8/8` tabelas preservando `ENABLE` + `FORCE ROW LEVEL SECURITY` e rejeitando `INSERT` no ledger.

## 3. Falhas Encontradas e Corrigidas na Auditoria

1. **Dono de tabela na criação SQL (`8eb623d`):** `SET LOCAL ROLE cz_owner` fora de bloco `BEGIN/COMMIT` mantinha `postgres` como dono; corrigido para `SET ROLE cz_owner` em `00_roles_and_schema.sql` e `01_rls_policies.sql` (provado via `TestForceRLSAndDatabaseHardening`).
2. **Lookup de `NULLIF` sob `search_path = ''` (`8eb623d`):** `pg_catalog.nullif` falhou no parser SQL PG17; corrigido para palavra-chave nativa `NULLIF(...)`.
3. **`pg_restore` com `--no-owner=false` (`8eb623d`):** opção rejeitada na sintaxe PG17; removida para preservar autoria `cz_owner`.
4. **4 achados `gosec G124` + duplicação em cookies (`fb047eb`):** consolidado `setSessionCookies(..., maxAge)` com `#nosec G124` documentado (double-submit CSRF + exceção HTTP local via `ForceSecure`) e adicionado `TestCookieAttributesForceSecureAndHostOnly`, zerando os achados do `gosec` (`4 -> 0`).

## 4. Recomendações Prioritárias aos Terminais T2 / T3 / T4

1. **[P0 — T2 Game Engine]:** Alterar `DefaultAudience` em `core-zero-t02-game-engine/internal/auth/jwt.go:21` de `"core-zero-financial-core"` para `"core-zero-game-engine"` antes de reabilitar `:8081` (elimina confusão entre tokens de serviço).
2. **[P0 — T3 Frontend/PAM]:** Servir o Backoffice exclusivamente em `admin.localhost` e o Player em `player.localhost` com cookies host-only separados (`cz_admin_*` vs `cz_player_*`), `aud` distinta por origem (`core-zero-admin-api` vs `core-zero-player-bff`) e remoção das rotas `/player/*` do app Backoffice (`proxy.ts:17`).
3. **[P1 — T3 PAM]:** Rejeitar mutações em `csrf.ts:73-84` e `pam-proxy.ts:21-30` quando ambos `Origin` e `Referer` estiverem ausentes, e alterar `IGC_ENFORCE_ADMIN_MFA=true` no `.env.example`.
4. **[P1 — T1/T4 Integração]:** Adicionar verificação de revogação (`jti`) e enforcement de `scopes` no Financial Core quando integrado ao PAM/Payment Simulator, além de separar role `NOSUPERUSER NOBYPASSRLS` quando migrations de hardening PG17 forem autorizadas.

## 5. Limitações Declaradas

- `codeql` CLI não está instalado neste host (auditoria compensada com `semgrep --offline`, `gosec`, `go vet`, `govulncheck` e revisão manual).
- Regras SQL do `semgrep` customizado (`semgrep-security-lab.yml`) foram verificadas indiretamente via catálogo `pg_class`/`pg_proc`/`pg_roles` no PG17 real (`TestForceRLSAndDatabaseHardening`), pois o scanner local avaliou os alvos Go/multilang disponíveis.
- Um commit intermediário da feature branch (`f678278`, PoC `session_gateway.go`) totalizou `538` linhas antes da consolidação em `fb047eb`; preservado sem reescrita nem squash conforme política de imutabilidade Git.
