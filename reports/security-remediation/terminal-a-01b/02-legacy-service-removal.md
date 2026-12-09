# 02 — Remoção do Serviço Legado `services/pgsoft-h5`

- **Achados cobertos:** `AUDIT-A-CRIT-001`, `AUDIT-A-CRIT-002`, `AUDIT-A-CRIT-003`, `AUDIT-A-CRIT-009`, `AUDIT-A-NT-008`
- **Status final no código ativo:** `CRIT-001/002/003/009` = `FIXED_VERIFIED` (removido da árvore ativa); `CRIT-004` (`server.key` no histórico Git) = `CONTAINED`; `NT-008` = `CONTAINED` (excluído do runtime por política de segurança).

## 1. Inventário Pré-Remoção e Decomposição dos Commits

- Total removido em `security/mission-01-critical-remediation`: **2.276 arquivos** pertencentes exclusivamente a `services/pgsoft-h5`:
  1. `320b5df4`: **42 arquivos** (`server runtime`, `src/functions/*`, `src/controllers/*`, SQL, `package.json`, lockfiles vulneráveis).
  2. `043c5376`: **46 arquivos** (`src/jsons/*` com payloads/paytables estáticas).
  3. `b031728b`: **2.188 arquivos** (`src/public/*` bundles estáticos e assets de terceiros sem licença validada).

## 2. Verificação Pós-Remoção (HEAD `00865dcc`)

- `git ls-files services/pgsoft-h5` -> saída **vazia**.
- `ls services/` -> contém somente `financial-core`.
- `grep -rn "services/pgsoft-h5"` no workspace ativo -> zero imports executáveis ou acoplamentos em `compose.staging.yml`; apenas regras de proteção em `.dockerignore`, `.semgrep/core-zero-rules.yml` e relatórios históricos.
- `apps/player/src/app/api/pg/launch/route.ts:8-16` -> retorna HTTP `410` com erro `PGSOFT_SERVICE_QUARANTINED` (comprovado também via Playwright/HTTP no live stack e teste `apps/player/tests/unit/security-pgsoft-quarantine.test.ts`).
- `apps/player/src/lib/server/catalog-integrity.ts:27,61` -> `pgsoft_h5_status: "REMOVED_410"`.

## 3. Riscos Residuais & Preservação de Histórico

- Por governança (`HISTORY_REWRITE=FALSE`), os commits históricos `48ba2a763072` e `2aeca27f329a` continuam contendo `services/pgsoft-h5/server.key` e `services/pgsoft-h5/src/server.key` no Git log (documentado em `03-secret-rotation.md` e `04-gitleaks-scope-analysis.md`).
- No Terminal B (`Cassino-frontend-02`), confirmar que nenhum merge traga assets ou rotas PGSoft H5 de volta ao working tree ativo.
