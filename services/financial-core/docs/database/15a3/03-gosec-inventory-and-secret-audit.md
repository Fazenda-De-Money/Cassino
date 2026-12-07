# Inventário Gosec e Auditoria de Segredos — Missão 15A.3

## 1. Inventário dos 8 Achados Preexistentes do `gosec`

Execução verificada após as alterações da Missão 15A.3 (`mise exec -- gosec -quiet ./...`): **45 arquivos, 12.987 linhas, 8 achados** (`0` achados novos nos scripts/código da 15A.1 e 15A.3).

| # | Local (`arquivo:linha`) | Regra / CWE | Classificação | Impacto (Conexões / Auth / Segredos / DB / Integridade / Deploy) | Recomendação |
|---|---|---|---|---|---|
| 1 | `internal/db/pool.go:43` | `G115` (`CWE-190`) | `FALSE_POSITIVE_CONFIRMED` | Zero impacto: `envIntBounded("DB_MAX_CONNS", 64, 1, 512)` restringe `int` a `[1, 512]`, cabendo com folga em `int32`. | Manter ou usar `int32(max(...))` em T1 se desejado suprimir aviso estático. |
| 2 | `internal/db/pool.go:44` | `G115` (`CWE-190`) | `FALSE_POSITIVE_CONFIRMED` | Zero impacto: `envIntBounded("DB_MIN_CONNS", 4, 0, 512)` restringe `int` a `[0, 512]`. | Idem item 1. |
| 3 | `internal/auth/scopes.go:29` | `G101` (`CWE-798`) | `FALSE_POSITIVE_CONFIRMED` | Zero impacto: string constante pública `"admin:token:revoke"` nomeando escopo RBAC (não é segredo nem token). | Não alterar nome do escopo (contrato API). |
| 4 | `internal/testutil/env.go:118-124` | `G204` (`CWE-78`) | `LOW` | Afeta apenas testes locais efêmeros (`os.MkdirTemp`); binário `initdb` fixo, nunca compilado em produção. | Opcional: anotações `#nosec` locais após autorização. |
| 5 | `internal/testutil/env.go:146` | `G204` (`CWE-78`) | `LOW` | Afeta apenas testes locais efêmeros (`pg_ctl start` em `pgData` criado pelo processo de teste). | Idem item 4. |
| 6 | `internal/testutil/env.go:151` | `G204` (`CWE-78`) | `LOW` | Afeta apenas cleanup de testes locais efêmeros (`pg_ctl stop`). | Idem item 4. |
| 7 | `internal/testutil/env.go:155` | `G204` (`CWE-78`) | `LOW` | Afeta apenas testes locais efêmeros (`createdb` em `127.0.0.1` + `strconv.Itoa(pgPort)`). | Idem item 4. |
| 8 | `internal/testutil/env.go:171-177` | `G204` (`CWE-78`) | `LOW` | Afeta apenas testes locais efêmeros (`redis-server` em loopback + `strconv.Itoa(rPort)`). | Idem item 4. |

**Impacto consolidado:** nenhum dos 8 achados compromete conexões TLS, autenticação JWT/SCRAM, proteção de segredos, integridade do ledger, banco de dados `:5438` ou o deploy experimental CAIS.

## 2. Auditoria de Segredos em `roles_*.sql` vs Pacote Portátil

1. **Arquivos locais da 15A.1 (`roles_*.sql`) — excluídos do pacote:**
   - `.runtime-nextgen/pgdata-15a1/backups/roles_20261207T124842Z.sql`: linhas `17, 19, 21, 23, 27, 29, 31` contêm verifiers `SCRAM-SHA-256` das roles de laboratório.
   - `.runtime-nextgen/pgdata-15a1/backups/roles_20261207T124923Z.sql`: linhas `17, 19, 21, 23, 27, 29, 31` contêm verifiers `SCRAM-SHA-256` das roles de laboratório.
   - Ambos permaneceram estritamente na área local ignorada pelo Git e **não** foram copiados para `core-zero-db-cais-ready/`.
2. **Pacote portátil (`core-zero-db-cais-ready/` e `exports/`):**
   - `bootstrap/roles-bootstrap.sql` e `exports/roles-bootstrap.sql`: apenas DDL estrutural e grants (sem cláusula `PASSWORD`).
   - `bootstrap/01-roles-bootstrap.sql`: exige senhas parametrizadas (`>= 16` chars) geradas no momento do provisionamento.
   - `mise x gitleaks@8.30.1 -- gitleaks detect --no-git --source .runtime-nextgen/packages/core-zero-db-cais-ready --redact`: **`no leaks found`** (~341.20 KB verificados, `reports/secret-scan.json`).
   - Varredura textual anti-vazamento (`/home/`, `curto-circuito`, `SCRAM-SHA-256$`, `PRIVATE KEY`, `127.0.0.1:5438`, `systemctl`, `secrets.env`): **`0` ocorrências**.
