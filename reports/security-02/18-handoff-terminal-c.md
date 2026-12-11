# 18 — Handoff para o Terminal C (Reintegração Pós-`SECURITY-02`)

- **Branch de origem:** `security/mission-02-integrated-hardening`
- **Worktree:** `/home/curto-circuito/Documentos/DEV/Cassino-security-02`
- **Base incorporada (`INTEGRATION-RC-01`):** `f5c91e94637cdd6d29ff5966aaabcda9ed969ec4`
- **CODE_HEAD validado:** `0faae93a0067561f81c681709b4a1f285236269b` (9 commits de código/build/docs sobre `f5c91e94`)

## 1. O que o Terminal C deve integrar (sem `--ours` / `--theirs`)
1. **`services/financial-core` (`1eabb16d`):** `cmd/migrate -action=rotate-passwords` agora falha fechado por padrão caso falte qualquer senha de role `LOGIN` gerenciada (inclusive `CZ_FC_MONITOR_PASSWORD`). Atualizar scripts/ambientes com todas as 7 variáveis `CZ_FC_*_PASSWORD` antes de invocar rotação (ou usar `-allow-partial` apenas quando intencional em laboratório).
2. **`apps/backoffice` (`a309153a`, `49e10ed6`, `a603d05f`, `368a5d14`, `232c7afa`, `0faae93a`):**
   - `apps/backoffice/pnpm-lock.yaml` rastreado no Git + `apps/backoffice/Dockerfile` atualizado para `--frozen-lockfile --config.node-linker=hoisted`.
   - Mascaramento server-side obrigatório em `users`, `users/[id]`, `wallets`, `transactions`, `rounds`, `sessions`, `approvals`, `rewards` (`grants`) com `Cache-Control: no-store` global em `/api/v1/:path*`.
   - `?revealEmail=true` funciona em `/api/v1/admin/users` e `/api/v1/admin/users/[id]` apenas com `admin:users:read_pii` + MFA + log `ADMIN_USER_PII_REVEALED`.
   - Teto estático de Maker-Checker em `ROLE_PERMISSION_UPDATE` e bloqueio de auto-revisão/hierarquia + `requireMfaStepUp` em `PATCH /api/v1/admin/users/[id]/verifications`.
   - `/auth-preview` bloqueado (`404`) em produção sem `DESIGN_LAB=1`; `poweredByHeader: false`; escopo morto `ledger:admin` removido de `client.ts`.
3. **`apps/player` (`49e10ed6`, `655c3b43`, `6f174a20`, `0faae93a`) + `docs/integration/pgsoft-h5.md`:**
   - 5 rotas de preview (`/design-lab`, `/mobile-shell-preview`, `/auth-preview`, `/storybook`, `/diagnostics`) respondem `404` em produção sem `DESIGN_LAB=1`; `poweredByHeader: false`.
   - `/api/services/health`, `/api/catalog`, `/api/catalog/[model]` e `/api/fixtures` redigem endpoints e latências para chamadas não autenticadas em produção; `sim-report-client.ts` / `game-engine-client.ts` sem URLs em erros de verificação/catálogo; `Cache-Control: no-store` em `/api/:path*`.
   - `clearPlayerSessionCookies(denied, req)` em `/api/auth/me` e limpeza de `["history"]` em `resetIdentitySession`.
   - `docs/integration/pgsoft-h5.md:87` sanitizado.

## 2. Fronteiras com o Terminal B (Confirmadas Intactas)
- Nenhum componente visual, layout, navegação, página de catálogo, texto de acessibilidade ou configuração de jogos do Terminal B foi alterado entre `f5c91e94..0faae93a` (confirmado por revisão independente `f96e8ea7`).
- **`INT-DOC-01` corrigido:** registra-se formalmente que a entrega anterior do Terminal B em `INTEGRATION-RC-01` incluiu **21 arquivos de UI/marca** em `apps/backoffice`, sem alterações de API, auth ou DB.

## 3. Checagens Pré-Merge Recomendadas para a Futura `INTEGRATION-02`
1. Verificar `sha256sum -c checksums.sha256` em `reports/security-02/`.
2. Garantir `pnpm install --frozen-lockfile` no Backoffice e `RUN_LIVE_FC_TESTS=1` com todas as 7 senhas `CZ_FC_*_PASSWORD` configuradas.
3. Reexecutar os 28 testes E2E + 60 viewports axe do Terminal B em conjunto com os `70` checks HTTP + `12` E2E/CSP de segurança antes de qualquer tag candidata.
4. Decidir com o proprietário o desligamento do servidor legado `:3700` (`PID 80483`) e a janela de rotação no `:5438`.
