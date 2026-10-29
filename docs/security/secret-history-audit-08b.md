# Auditoria de Regressão de Segredos no Histórico Git e Artefatos (`CORE_ZERO` — Missão 08B)

**Política de Segurança:** Nenhum valor literal de segredo é reproduzido neste documento. Todos os achados citam exclusivamente terminal, commit, caminho de arquivo, linha, regra e ação recomendada. **Nenhum histórico foi reescrito (`git rebase`/`filter-repo` não executados).**

---

## 1. Resumo por Terminal e Repositório

| Terminal | Escopo Inspecionado | Working Tree (`gitleaks --no-git`) | Histórico Git (`gitleaks git` + regex histórico) | Artefatos Runtime / WAL / Logs | Status de Publicação |
| --- | --- | --- | --- | --- | --- |
| **T1** (`core-zero-financial-core`) | `feat/mission-01-financial-core..HEAD` | N/A (repo irmão) | `3` achados (`generic-api-key`) | `core-zero.log` (`4.3 MB`): `0` | **`BLOCKED_HISTORICAL_SECRET`** |
| **T2** (`core-zero-t02-game-engine`) | `main..HEAD` | N/A (repo irmão) | `1` achado (`generic-api-key`) | N/A (`0` arquivos) | **`BLOCKED_HISTORICAL_SECRET`** |
| **T3** (`core-zero-t03-backoffice`) | `main..HEAD` | Limpo após `dbd3e0d` | `2` achados históricos (`pre-dbd3e0d`) | `igaming-core-pam.db-wal` (`1.53 MB`): `0` | **`BLOCKED_HISTORICAL_SECRET`** |
| **T4** (`core-zero-t04-payments`) | `main..HEAD` | **`0` leaks** (`1.71 MB`) | `3` achados históricos de teste | `payments-runtime.sqlite-wal` + `.log`: `0` | **`BLOCKED_HISTORICAL_SECRET`** |

---

## 2. Inventário Detalhado sem Exposição de Valores

1. **Terminal 1 (`core-zero-financial-core`):**
   - `fixtures/integration/game-engine-two-phase.json:10` (commit `9c996aa4`, regra `generic-api-key`): string idempotente/chave de fixture sintética no histórico.
   - `internal/auth/token_test.go:11` e `internal/auth/token_test.go:136` (commit `5158b944`, regra `generic-api-key`): constante de segredo HMAC `HS256` de teste no histórico.
2. **Terminal 2 (`core-zero` — `feat/t02-*`):**
   - `internal/integration/harness_test.go:86` (commit `8dde70e9`, regra `generic-api-key`): literal sintético no harness de integração.
3. **Terminal 3 (`core-zero` — `feat/t03-*`):**
   - `apps/backoffice/README.md` e `apps/backoffice/src/app/login/page.tsx` (commits anteriores a `dbd3e0d`, regra `historical-removed-literal-credential`): embora o commit `dbd3e0d` (`fix(security): remover senha literal sintetica do /login e README`) tenha removido a senha da árvore atual, o valor literal anterior permanece acessível no histórico Git da branch.
4. **Terminal 4 (`core-zero` — `feat/t04-*`):**
   - `tests/integration/payment-financial-core.test.ts:109` (commit `960ecb84`), `tests/integration/webhook-worker-recovery.test.ts:73` (commit `6eb7cddd`) e `tests/integration/webhook-idempotency.test.ts:161` (commit `91fed1a2`), regra `generic-api-key`: literais sintéticos de `idempotencyKey` em testes, posteriormente substituídos no HEAD atual pelo commit `1afd6ca` (`gitleaks --no-git = 0`).

---

## 3. Verificação de WAL, Logs, Tokens HS256 e Backups

- **Logs do Financial Core (`core-zero.log`, `4.306.494 B`):** `0` JWTs `HS256`, `0` headers `Bearer`, `0` chaves privadas PEM.
- **SQLite WAL do Backoffice (`igaming-core-pam.db-wal`, `1.532.672 B`):** `0` padrões de tokens/segredos expostos.
- **SQLite WAL e Logs do Payment Simulator (`payments-runtime.sqlite-wal` `782.832 B`, `payments-runtime.log` `6.960 B`):** `0` vazamentos; arquivos mantidos fora do Git (`.gitignore`) e banco com permissão restrita `0o600`.
- **Backup HMAC (`verify:backup`):** backups validados com recusa explícita caso contenham padrões de segredos ou permissões acima de `0o600`.

## 4. Recomendações de Remediação Pré-Publicação

1. **Rotação preventiva obrigatória:** antes de qualquer publicação remota autorizada no futuro, rotacionar qualquer chave sintética de integração local (`env.sh`, tokens `HS256` de dev e credenciais seed do PAM).
2. **Saneamento de histórico mediante autorização explícita do dono:** como a reescrita automática é proibida (`LOCAL_ONLY = TRUE`), branches afetadas permanecem marcadas como `BLOCKED_HISTORICAL_SECRET` nos relatórios de release até decisão humana (ou `git filter-repo` / geração de branch limpa consolidada fora desta missão).
