# 04 — Análise de Escopos Gitleaks (`8.30.1`, `--redact`)

- **Ferramenta:** `mise x gitleaks@8.30.1 -- gitleaks` (execução redigida após remoção de `services/pgsoft-h5` e recompilação de `.next`).
- **Política aplicada:** **zero** allowlists genéricas para esconder achados; separação rigorosa dos 5 escopos exigidos pela Seção 07.

## 1. Resumo Comparativo por Escopo

| Escopo | Alvo / Comando | Bytes | Commits | Total Hits | Regras | Análise |
| --- | --- | --- | --- | ---: | --- | --- |
| `WORKING_TREE` | `gitleaks detect --no-git --source . --redact` | ~238.17 MB | N/A | `42` | `generic-api-key: 42`, `private-key: 0` | Fixtures JSON sintéticas, testes unitários, chunks `.next` e `node_modules` locais |
| `TRACKED_FILES` | `git archive HEAD` extraído em `/tmp/gl_inspect_01b` | ~55.40 MB | N/A | `24` | `generic-api-key: 24`, `private-key: 0` | Exclusivamente strings determinísticas de teste (`token_test.go`, `hardened_auth_integration_test.go`, `isolation-06c.test.ts`, `security-bff-secret.test.ts`, fixtures `slots-*.fixture.json`, `consumer-lab/src/constants.ts`) |
| `BUILD_ARTIFACTS` (Backoffice) | `apps/backoffice/.next` | ~77.43 MB | N/A | `8` | `generic-api-key: 8` | Manifestos Next.js / chunks SSR sintéticos |
| `BUILD_ARTIFACTS` (Player) | `apps/player/.next` | ~132.75 MB | N/A | `19` | `generic-api-key: 19` | Hashes SHA-256 de fixtures e manifesto Next.js (inclui `AUDIT-A-FP-001`, 0 segredos reais e 0 chaves Admin) |
| `CURRENT_BRANCH_HISTORY` | `gitleaks git --log-opts="origin/main..HEAD"` | ~196 KB | 19 (em `24133605`) | `1` | `generic-api-key: 1` | `cd391db6` `apps/player/tests/unit/security-bff-secret.test.ts:26` (literal legado em asserção de bloqueio) |
| `ALL_AUTHORIZED_LOCAL_REFS` | `gitleaks git --redact` | ~122.99 MB | 2.325 | `125` | `generic-api-key: 121`, `private-key: 4` | **Histórico anterior a `origin/main` mantém `4` hits `private-key`** |

## 2. Reconciliação Exata dos "4 Commits Históricos"

A auditoria anterior mencionou informalmente "4 ocorrências históricas"; a inspeção detalhada (`gitleaks git --redact --report-format json`) comprova que se trata de **4 ocorrências em 2 commits × 2 arquivos**:
1. `48ba2a763072c286d57da323505948f98ceda1cbd` (`2026-12-08 21:24 +0000`) — `services/pgsoft-h5/server.key` (`line 1`, `private-key`) e `services/pgsoft-h5/src/server.key` (`line 1`, `private-key`).
2. `2aeca27f329aa3ad4321560c1bed79c789db7ee9` (`2026-12-08 23:15 +0000`) — `services/pgsoft-h5/server.key` (`line 1`, `private-key`) e `services/pgsoft-h5/src/server.key` (`line 1`, `private-key`).

Por isso **não** declaramos `ZERO_LEAKS` global: o working tree (`HEAD`) está livre de chaves privadas (`0` `private-key`), mas o histórico Git retém essas 4 entradas (`AUDIT-A-CRIT-004 = CONTAINED`).

## 3. Verificação nos Relatórios e SBOM Gerados

- `sbom-cyclonedx.json`: validado com `gitleaks detect --no-git --redact` -> `no leaks found` (167.39 KB).
- Todos os relatórios em `reports/security-remediation/terminal-a-01b/` serão validados pelo mesmo comando antes do commit final.
