# 00 — Sumário Executivo (`SECURITY-01B`)

- **Repositório / Branch:** `Fazenda-De-Money/Cassino` · `security/mission-01-critical-remediation`
- **Worktree:** `/home/curto-circuito/Documentos/DEV/Cassino-security-01`
- **Base:** `origin/main @ c6b7db0b` · **Baseline SECURITY-01:** `2fcaec8a` (15 commits) · **HEAD Final (`01B`):** `00865dcc` (25 commits de implementação/auditoria antes dos lotes de relatório)
- **Política:** `HISTORY_REWRITE=FALSE`, `GIT_PUSH=FALSE`, `MAIN_MERGE=FALSE`, `REMOTE_DEPLOYMENT=FALSE`, `EXTERNAL_EXPOSURE=FALSE`

## 1. Evolução e Estado dos 44 Achados (Seção 20)

| Categoria | Inicial | `FIXED_VERIFIED` | `CONTAINED` | `PARTIALLY_FIXED` | `BLOCKED` | `NOT_TESTED` | `FALSE_POSITIVE_CONFIRMED` |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `CRITICAL` | 9 | 7 | 2 | 0 | 0 | 0 | 0 |
| `HIGH` | 11 | 5 | 1 | 5 | 0 | 0 | 0 |
| `MEDIUM` | 8 | 3 | 0 | 4 | 1 | 0 | 0 |
| `LOW` | 4 | 0 | 1 | 3 | 0 | 0 | 0 |
| `FALSE_POSITIVE` | 4 | 0 | 0 | 0 | 0 | 0 | 4 |
| `NOT_TESTED` | 8 | 0 | 1 | 2 | 0 | 5 | 0 |
| **Total** | **44** | **15** | **5** | **14** | **1** | **5** | **4** |

- **`CRITICAL_UNCONTAINED` = `0`** · **`CRITICAL_CONTAINED` = `2`** (`CRIT-004` histórico Git `server.key`; `CRIT-008` Crash isolado em `410`) · **`CRITICAL_NOT_CLOSED` = `2`**.
- **`HIGH_REMAINING` = `6`** (`HIGH-001` regressão CSRF nos 3 arquivos do Terminal B + `/api/verify` + `/api/services/health`; `HIGH-004` `:5438` vivo e default `pool.go`; `HIGH-006` frontend Player 6 chars vs PAM 12 chars; `HIGH-007` Dockerfiles sem lockfile/`@sha256` + git fetch no build; `HIGH-008` unificação VCR/RAM vs FCRED; `HIGH-009` log JSON em `/tmp`).

## 3. Principais Avanços desta Missão (`320b5df4` .. `00865dcc`)

1. **Remoção integral de `services/pgsoft-h5`** do working tree (2.276 arquivos em 3 commits), zerando superfície de SQLi, manipulation/rigging e RCE `mysql2`.
2. **Rotação e hardening de migrations (`AUDIT-A-HIGH-004`):** novo comando `migrate -action=rotate-passwords` (`migrations/rotate.go`), validado em ciclo limpo/upgrade/rollback/SCRAM-SHA-256 em PG 17.12 descartável.
3. **Completude real de backup sob `FORCE RLS` (`AUDIT-A-HIGH-003`):** validada paridade por tabela, por identidade e digest SHA-256 nas 12 tabelas protegidas por `FORCE RLS`.
4. **Fechamento da elevação implícita no RLS (`AUDIT-A-CRIT-007`):** removida promoção silenciosa de `Actor{}` vazio para `api`/`service` em `internal/ledger/types.go` e `rls_context.go`.
5. **Reauditoria adversarial independente (`5415037b`):** detectou 4 problemas reais (`compose.staging.yml` bloqueado por anti-SSRF sem allowlist no PAM, IDOR de `gameId` em Mines, CSRF em 5 callers do Player e múltiplos headers `Authorization`/`X-API-Key` no FC), todos corrigidos nos commits `89bc5f94` e `00865dcc` (exceto 3 arquivos exclusivos do Terminal B listados no handoff).

## 4. Veredito de Homologação

**`REMEDIATED_FOR_LOCAL_STAGING_INTEGRATION_ONLY — NOT_APPROVED_FOR_PRODUCTION`**
O sistema **não está aprovado para produção**. Permanece restrito a `127.0.0.1` e dados sintéticos até concluir a integração coordenada com o Terminal B, rotação manual de segredos em instâncias vivas e itens `MEDIUM`/`HIGH` residuais (Zero Trust/WebAuthn no Backoffice, imagens base por SHA-256, criptografia/retenção LGPD em SQLite e nonces CSP).
