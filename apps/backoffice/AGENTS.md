# AGENTS.md — TERMINAL 3 (`apps/backoffice`)

Política permanente de isolamento e entrega local do **Terminal 3 — PAM, Back-Office & Wallet Integration** (`CORE_ZERO — MISSION 06B`).

## 1. Escopo e Isolamento
- **Worktree exclusiva:** `/home/curto-circuito/Documentos/DEV/core-zero-t03-backoffice`
- **Escopo autorizado:** `apps/backoffice/`, `docs/pam/`, `docs/research/03-player-management.md`, `docs/pending-prs/terminal-03/`.
- **Proibido modificar:** código ou documentação dos Terminais 1 (`Financial Core`), 2 ou 4, nem arquivos compartilhados no repositório principal `/home/curto-circuito/Documentos/DEV/core-zero`.

## 2. Política Local-Only (Inviolável)
- Proibido `git push`, PR remoto, issue remota, publicação de branch, tag/release remota, GitHub Actions remotas ou exposição em rede pública (`0.0.0.0`).
- Bind obrigatório do back-office: `http://127.0.0.1:3000`.
- Proibido `git commit --amend`, `git rebase`, `squash` ou reescrita de histórico.
- Nunca usar `git add .` indiscriminado; sempre adicionar apenas arquivos do escopo da alteração.

## 3. Granularidade de Commits
- **Limite preferencial:** 400 linhas alteradas (`adições + exclusões`).
- **Limite absoluto:** 500 linhas alteradas por commit (`git diff --cached --numstat`).
- Antes de cada commit: conferir `git diff --cached --stat`, `git diff --cached --numstat` e `git diff --cached --check`.
- Caso um bloco ultrapasse 500 linhas, subdividir funcionalmente (contratos, config, adapters, rotas, UI, testes, docs).

## 4. Registro de Futuras PRs
- Registrar todas as futuras PRs em `docs/pending-prs/terminal-03/PR-T03-XXX.md` + `INDEX.md`, preservando branch base, branch de implementação, SHAs, contagem de linhas por commit, dependências, testes, riscos, status local e ordem futura de publicação.

## 5. Segredos e Integração
- Proibido usar prefixo `NEXT_PUBLIC_*` para chaves do Financial Core ou segredos PAM.
- Chaves `FINANCIAL_CORE_CLIENT_API_KEY` e `FINANCIAL_CORE_ADMIN_API_KEY` residem exclusivamente em adaptadores server-side protegidos por `import "server-only"`.
- Dados reais do Financial Core (`LIVE_FINANCIAL_CORE`), dados simulados locais (`SIMULATED_PAM_LOCAL`) e indisponibilidade (`DISCONNECTED` / `UNAVAILABLE`) nunca podem ser mascarados entre si.
