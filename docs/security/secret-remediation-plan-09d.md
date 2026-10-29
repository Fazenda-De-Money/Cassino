# Plano de Remediação e Saneamento de Credenciais Históricas (`CORE_ZERO` — Missão 09D)

> **Invariante Permanente:** Nenhuma ferramenta de reescrita (`git filter-repo`, `git rebase -i`, `git push --force`) é executada neste ambiente (`HISTORY_REWRITES = 0`). Toda remoção real de histórico requer aprovação expressa do dono.

---

## 1. Matriz de Credenciais Afetadas e Impacto

| Terminal / Repo | Ocorrência (Commit / Arquivo) | Classificação | Serviços Dependentes | Necessidade de Rotação | Impacto de Revogação |
| --- | --- | --- | --- | --- | --- |
| **T1** (`core-zero-financial-core`) | `5158b944` (`internal/auth/token_test.go:11,136`) | `SYNTHETIC` | Testes HMAC HS256 / T1 auth | Baixo (se idêntica a `env.sh` local, rotacionar) | Nulo em runtime simulado; exige reinício local se chave de `env.sh` mudar |
| **T1** (`core-zero-financial-core`) | `9c996aa4` (`fixtures/integration/game-engine-two-phase.json:10`) | `FIXTURE` | Testes fixture T1 | Não (chave idempotente de fixture) | Zero impacto em runtime |
| **T2** (`core-zero`) | `8dde70e9` (`internal/integration/harness_test.go:86`) | `SYNTHETIC` | Harness T2 | Opcional (chaves de teste dedicadas) | Exige atualização apenas se harness compartilhar chave de dev |
| **T3** (`core-zero`) | Pré-`dbd3e0d` (`apps/backoffice/README.md`, `login/page.tsx`) | `SYNTHETIC` (removida no HEAD) | Back-office PAM (`/login`, seed) | **Recomendada antes de exposição externa** | Requer atualização de `.env.local` / seed do T3 |
| **T4** (`core-zero`) | `960ecb84`, `6eb7cddd`, `91fed1a2` (`tests/integration/*.test.ts`) | `FALSE_POSITIVE` (substituído no HEAD `1afd6ca`) | Suíte Vitest T4 | Não (idempotency keys de teste) | Zero impacto em runtime |

---

## 2. Ordem de Execução Autorizada (Quando Houver Publicação Futura)

1. **Congelamento controlado:** confirmar working trees limpos e gerar backups `.bundle` completos de todos os terminais antes de qualquer mutação.
2. **Rotação de credenciais sintéticas locais (`env.sh`, PAM dev seed, T2/T4 webhooks locais):** substituir chaves compartilhadas de desenvolvimento por variáveis injetadas em runtime via `kh` / `.env.local` não rastreados.
3. **Saneamento de histórico mediante autorização explícita:** optar entre:
   - *(Opção A recomendada — sem reescrita em branches de trabalho)*: exportar patch/branch limpa de publicação consolidada já contendo as correções do `HEAD` (`dbd3e0d`, `1afd6ca`) e `.gitleaks.toml` explícito para fixtures/false-positives; ou
   - *(Opção B — `git filter-repo` sob autorização formal do dono)*: substituir blobs históricos específicos em clone espelho isolado, **invalidando todos os SHAs antigos**.
4. **Testes pós-saneamento:** rodar `gitleaks git`, `gitleaks detect --no-git`, `pnpm run security:guard`, `Semgrep`, `pnpm test` e `LIVE_FINANCIAL_CORE_TESTS=1`.
5. **Rollback:** restaurar imediatamente a partir dos `.bundle` preservados com `git bundle verify` antes da operação.

---

## 3. Impacto sobre SHAs, Futuras PRs e Git Bundles

- **SHAs:** qualquer execução da Opção B (`git filter-repo`) reescreve todos os SHAs descendentes do commit alterado; portanto deve ocorrer apenas em etapa dedicada antes de abrir PRs remotas.
- **Futuras PRs (`docs/pending-prs/terminal-0{1..4}/`):** se SHAs mudarem no saneamento autorizado, todos os manifestos `SHA da base`, `SHA final` e `Lista de commits` deverão ser regenerados a partir das branches saneadas.
- **Git Bundles:** bundles anteriores contendo histórico pré-saneamento (`.runtime/bundles/`, `reports/bundles/`, `core-zero-t03-backup*.bundle`, `.local-recovery/terminal-04/`) devem permanecer protegidos com permissão restrita (`chmod 0600`) e **jamais** incluídos dentro de artefatos públicos.
