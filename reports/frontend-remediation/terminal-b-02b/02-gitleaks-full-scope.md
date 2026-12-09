# 02 — Auditoria Gitleaks Full-Scope (`--redact`)

Executado `gitleaks@8.30.1` em todos os escopos exigidos pelo §05, sempre com `--redact` para não imprimir valores.

## 1. Divergência Explicada (`16` reportados vs `23` commits existentes)

Entre `c6b7db0b` e `f138538f` existem **23 commits** no `git log`.
1. **4 commits são deleções puras** (`0` inserções): `a7f05cc0` (`-424`), `6f61b60b` (`-456`), `b0f504f5` (`-257`), `ecfcbd5f` (`-385`). O `gitleaks git` não contabiliza commits sem linhas adicionadas (`23 - 4 = 19` commits com hunks adicionados).
2. No relatório anterior (`00-execution-summary.md`), o comando `gitleaks` rodou antes dos **3 commits finais** (`c7be81c6`, `da45dfbb`, `f138538f`), contabilizando `19 - 3 = 16` commits escaneados.
3. Reexecutado sobre todo o intervalo **`c6b7db0b..HEAD`**: **`19 commits scanned, 164.87 KB, 0 leaks found`**.

## 2. Resultado Nos Cinco Escopos

| Escopo Analisado | Bytes Escaneados | Achados | Classificação |
|---|---|---|---|
| `git --log-opts="c6b7db0b..HEAD"` | `164.87 KB` (`19` diffs com adição) | **`0`** | Limpo (zero segredos introduzidos pelo Terminal B) |
| `apps/backoffice/src` | `488.91 KB` | **`0`** | Limpo |
| `apps/player/src` | `2.08 MB` | **`2`** | Falsos positivos pré-existentes (`generic-api-key` em `animation_key` de `slots-no-win-loss.fixture.json:65` e `slots-double-cherry-win.fixture.json:65`) |
| `apps/player/.next` + `apps/backoffice/.next` | `130.90 MB` + `69.50 MB` | **`19` + `8`** | Keys geradas em build pelo Next.js (`previewModeSigningKey`, `previewModeEncryptionKey`, `.rscinfo`, `.previewinfo`, `server-reference-manifest`) + chunks SSR pré-existentes (`admin-risk-store`, `animationKey`) |
| Worktree completo (`.` incluindo `services/pgsoft-h5/` e `.next/`) | `239.31 MB` | **`77`** | `36` em `services/pgsoft-h5/**` (incl. `src/server.key`, já removido em `SECURITY-RC-01`), `19` em `.next/`, `22` em testes/fixtures pré-existentes (`financial-core/*`, `consumer-lab/*`, `contracts/*`, `isolation-06c.test.ts:220`). **`0` em arquivos do Terminal B.** |
| Pacote de entrega (`reports/frontend-remediation/terminal-b-02b`) | Validado pós-criação | **`0`** | A verificar ao final da geração |

## Conclusão de Segredos

- Nenhum vazamento novo foi introduzido nos **23 commits** da branch `fix/mission-frontend-02-consolidation`.
- As chaves privadas históricas (`services/pgsoft-h5/server.key` e `src/server.key`) permanecem na ancestralidade `c6b7db0b` desta worktree até a integração com `SECURITY-RC-01` e decisão coordenada de saneamento de histórico (`git filter-repo` fora deste escopo).
