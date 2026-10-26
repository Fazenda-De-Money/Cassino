# AGENTS.md — TERMINAL 3 (`apps/backoffice`)

Política permanente de isolamento e entrega local do **Terminal 3 — PAM, Back-Office & Wallet Integration** (`CORE_ZERO — MISSIONS 06B / 07A`, `LOCAL_ONLY = TRUE`, `REMOTE_PUBLICATION_ALLOWED = FALSE`, `REMOTE_DEPLOYMENT_ALLOWED = FALSE`, `REAL_MONEY_ENABLED = FALSE`).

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
- Preservar integralmente `PR-T03-001` até `PR-T03-008` e registrar novas futuras PRs a partir de `PR-T03-009` em `docs/pending-prs/terminal-03/PR-T03-XXX.md` + `INDEX.md`, com identificador, título, descrição, branch base + SHA, branch de implementação + SHA final, commits individuais, linhas adicionadas/removidas por commit, dependências, testes, evidências, riscos residuais, status local e ordem futura de publicação.
- Atualizar e validar backup Git bundle local com `git bundle verify`.

## 5. Segredos, Autenticação HS256 e Integração
- Proibido usar prefixo `NEXT_PUBLIC_*` para chaves do Financial Core ou segredos PAM; nunca registrar senhas ou tokens em commits, logs, docs ou screenshots.
- Integração com Financial Core (`:8080`) usa exclusivamente JWT HS256 estrito (`Authorization: Bearer <token>`, `iss=core-zero-pam`, `aud=core-zero-financial-core`, `sub`, `role` em `player|service|admin`) ou API key administrativa autorizada no gateway server-side protegido por `import "server-only"`; `X-Actor-ID` nunca é enviado nem aceito como identidade.
- Dados reais do Financial Core (`LIVE_FINANCIAL_CORE`), dados simulados locais (`SIMULATED_PAM_LOCAL`) e indisponibilidade (`DISCONNECTED` / `UNAVAILABLE` / `MISCONFIGURED`) nunca podem ser mascarados entre si.
