# Índice de Futuras PRs — Terminal 3 (`CORE_ZERO — MISSIONS 06B / 07A / 08A / 09C / 04A / 04A.2`)

- **Política:** Trabalho 100% local (`REMOTE_PUSH_COUNT = 0`, `REMOTE_PR_COUNT = 0`, `REMOTE_DEPLOY_COUNT = 0`, histórico linear sem squash/rebase/amend).
- **Branch Baseline:** `feat/t03-00-pam-baseline` (`b8fdb37`) — subdivide arquivos da Missão 03/Auditoria em commits `<= 499` linhas a partir de `main` (`b41235f`).
- **Bundles de recuperação locais:**
  - Missões 06B/07A (preservado intacto): `/home/curto-circuito/Documentos/DEV/core-zero-t03-backup.bundle`
  - Missão 08A (versionado): `/home/curto-circuito/Documentos/DEV/core-zero-t03-backup-08a.bundle`
  - Missões 04A / 04A.2 Esmeralda Clássica (versionado): `/home/curto-circuito/Documentos/DEV/core-zero-t03-backup-04a2.bundle`

| Ordem | Identificador | Título | Branch Base (`SHA`) | Branch Implementação (`SHA`) | Status Local |
| :---: | :--- | :--- | :--- | :--- | :--- |
| 0 | `BASELINE` | Baseline PAM + Back-Office granular | `main` (`b41235f`) | `feat/t03-00-pam-baseline` (`b8fdb37`) | Pronto |
| 1 | [PR-T03-001](./PR-T03-001.md) | Política, bind `127.0.0.1:3000` e pesquisa 06B | `feat/t03-00-pam-baseline` (`b8fdb37`) | `feat/t03-01-isolation-runtime` (`c375e34`) | Pronto |
| 2 | [PR-T03-002](./PR-T03-002.md) | Contratos Zod, config anti-SSRF e mock OpenAPI | `feat/t03-01-isolation-runtime` (`c375e34`) | `feat/t03-02-financial-contracts` (`9608eee`) | Pronto |
| 3 | [PR-T03-003](./PR-T03-003.md) | Adaptador HTTP resiliente e testes unitários | `feat/t03-02-financial-contracts` (`9608eee`) | `feat/t03-03-financial-adapter` (`8155688`) | Pronto |
| 4 | [PR-T03-004](./PR-T03-004.md) | Serviço BFF híbrido e 10 rotas integradas | `feat/t03-03-financial-adapter` (`8155688`) | `feat/t03-04-financial-bff-authz` (`2c74518`) | Pronto |
| 5 | [PR-T03-005](./PR-T03-005.md) | Resiliência UI, a11y e Dashboard de saúde local | `feat/t03-04-financial-bff-authz` (`2c74518`) | `feat/t03-05-dashboard-resilience-ui` (`99b0454`) | Pronto |
| 6 | [PR-T03-006](./PR-T03-006.md) | Carteiras, Transações, Reconciliação e Carteira PAM | `feat/t03-05-dashboard-resilience-ui` (`99b0454`) | `feat/t03-06-wallet-history-ui` (`1acbad3`) | Pronto |
| 7 | [PR-T03-007](./PR-T03-007.md) | Testes de integração (9 cenários) e E2E Playwright | `feat/t03-06-wallet-history-ui` (`1acbad3`) | `feat/t03-07-integration-e2e-tests` (`7fa4cd0`) | Pronto |
| 8 | [PR-T03-008](./PR-T03-008.md) | Relatórios 06B, auditoria Semgrep e ledger PRs | `feat/t03-07-integration-e2e-tests` (`7fa4cd0`) | `feat/t03-08-audit-perf-docs` (`534c3ed`) | Pronto |
| 9 | [PR-T03-009](./PR-T03-009.md) | Compatibilidade HS256, remoção `X-Actor-ID` e mock realista | `feat/t03-08-audit-perf-docs` (`534c3ed`) | `feat/t03-09-hs256-auth-compat` (`737d9d6`) | Pronto |
| 10 | [PR-T03-010](./PR-T03-010.md) | Autorização financeira integrada BFF (`404`, spoof, revogação) | `feat/t03-09-hs256-auth-compat` (`737d9d6`) | `feat/t03-10-integrated-financial-authz` (`dfe3524`) | Pronto |
| 11 | [PR-T03-011](./PR-T03-011.md) | Live contract tests contra Financial Core (`127.0.0.1:8080`) | `feat/t03-10-integrated-financial-authz` (`dfe3524`) | `feat/t03-11-live-contract-tests` (`bc9ae2c`) | Pronto |
| 12 | [PR-T03-012](./PR-T03-012.md) | Revisão e eliminação das 15 ocorrências SQL | `feat/t03-11-live-contract-tests` (`bc9ae2c`) | `feat/t03-12-sql-hardening` (`04c1e5d`) | Pronto |
| 13 | [PR-T03-013](./PR-T03-013.md) | MFA admin fail-closed, 6 rotas step-up e higiene de credenciais | `feat/t03-12-sql-hardening` (`04c1e5d`) | `feat/t03-13-mfa-admin-security` (`8befb20`) | Pronto |
| 14 | [PR-T03-014](./PR-T03-014.md) | Dashboard de 4 serviços locais e visão `404` não provisionada | `feat/t03-13-mfa-admin-security` (`8befb20`) | `feat/t03-14-local-services-dashboard` (`feb3357`) | Pronto |
| 15 | [PR-T03-015](./PR-T03-015.md) | Testes E2E Playwright integrados (`:8080` + TOTP MFA real) | `feat/t03-14-local-services-dashboard` (`feb3357`) | `feat/t03-15-integrated-e2e-tests` (`430fe60`) | Pronto |
| 16 | [PR-T03-016](./PR-T03-016.md) | Relatórios 07A, Semgrep `84` regras e ledger final | `feat/t03-15-integrated-e2e-tests` (`430fe60`) | `feat/t03-16-audit-perf-docs-07a` (`6b3bfdb`) | Pronto |
| 17 | [PR-T03-017](./PR-T03-017.md) | Pesquisa 08A e fundação `apps/player/` (`127.0.0.1:3002`) | `feat/t03-16-audit-perf-docs-07a` (`6b3bfdb`) | `feat/t03-17-player-foundation` (`b8dd3a5`) | Pronto |
| 18 | [PR-T03-018](./PR-T03-018.md) | `MARCA.md`/`DESIGN.md`, tokens OKLCH dark-first e UI store | `feat/t03-17-player-foundation` (`b8dd3a5`) | `feat/t03-18-design-tokens` (`f118354`) | Pronto |
| 19 | [PR-T03-019](./PR-T03-019.md) | Biblioteca de componentes acessíveis (`DataTable`, `Modal`, etc.) | `feat/t03-18-design-tokens` (`f118354`) | `feat/t03-19-component-library` (`1a565e3`) | Pronto |
| 20 | [PR-T03-020](./PR-T03-020.md) | `PlayerShell` responsivo, `QueryProvider`, `/`, `/help` | `feat/t03-19-component-library` (`1a565e3`) | `feat/t03-20-responsive-layout` (`2b1be60`) | Pronto |
| 21 | [PR-T03-021](./PR-T03-021.md) | Autenticação integrada via BFF proxy PAM, `/login`, `/register` | `feat/t03-20-responsive-layout` (`2b1be60`) | `feat/t03-21-integrated-auth` (`3df623e`) | Pronto |
| 22 | [PR-T03-022](./PR-T03-022.md) | Catálogo experimental + adaptador Game Engine (`/catalog`) | `feat/t03-21-integrated-auth` (`3df623e`) | `feat/t03-22-experimental-catalog` (`66eeaa8`) | Pronto |
| 23 | [PR-T03-023](./PR-T03-023.md) | Carteira FCRED e histórico paginado (`/wallet`, `/history`) | `feat/t03-22-experimental-catalog` (`66eeaa8`) | `feat/t03-23-wallet-history` (`8890c6d`) | Pronto |
| 24 | [PR-T03-024](./PR-T03-024.md) | Simulation Studio e gráficos SVG IC 95% | `feat/t03-23-wallet-history` (`8890c6d`) | `feat/t03-24-simulation-studio` (`1193981`) | Pronto |
| 25 | [PR-T03-025](./PR-T03-025.md) | Avaliação Phaser/PixiJS e POCs de apresentação lazy | `feat/t03-24-simulation-studio` (`1193981`) | `feat/t03-25-game-rendering-sdk` (`59fe297`) | Pronto |
| 26 | [PR-T03-026](./PR-T03-026.md) | 15 rotas PAM BFF + `/profile`, `/verification`, `/settings`, `/security` | `feat/t03-25-game-rendering-sdk` (`59fe297`) | `feat/t03-26-profile-security` (`dbb8ab5`) | Pronto |
| 27 | [PR-T03-027](./PR-T03-027.md) | Integração 5 portas no Player e painel do Back-Office | `feat/t03-26-profile-security` (`dbb8ab5`) | `feat/t03-27-services-integration` (`3a06218`) | Pronto |
| 28 | [PR-T03-028](./PR-T03-028.md) | Investigação RSS, otimizações Back-Office e benchmarks separados | `feat/t03-27-services-integration` (`3a06218`) | `feat/t03-28-performance-rss` (`7ccd218`) | Pronto |
| 29 | [PR-T03-029](./PR-T03-029.md) | Suíte Playwright E2E, teste de segredos no bundle e screenshots | `feat/t03-28-performance-rss` (`7ccd218`) | `feat/t03-29-tests-e2e` (`4f7f695`) | Pronto |
| 30 | [PR-T03-030](./PR-T03-030.md) | Auditoria 08A, Semgrep, ledger final e novo bundle versionado | `feat/t03-29-tests-e2e` (`4f7f695`) | `feat/t03-30-audit-docs-ledger` (`HEAD`) | Pronto |
| 31–40 | — | Missão 09C (Simulation Studio, PixiJS v8, cross-app isolation, `axe-core`) | `feat/t03-30-audit-docs-ledger` | `feat/t03-31..40` (`2d380ba`) | Preservado (`git log`) |
| 41 | [PR-T03-041](./PR-T03-041.md) | Tokens compartilhados e contratos congelados para Terminal 4 | `feat/t03-40-integrated-e2e-tests` (`2d380ba`) | `feat/t03-41-shared-design-tokens` (`d2c6761`) | Pronto |
| 42 | [PR-T03-042](./PR-T03-042.md) | `ResponsiveContainer` centralizado até `1120 px` | `feat/t03-41-shared-design-tokens` (`d2c6761`) | `feat/t03-42-responsive-container` (`7575fff`) | Pronto |
| 43 | [PR-T03-043](./PR-T03-043.md) | `DesktopHeader` sticky `64 px` | `feat/t03-42-responsive-container` (`7575fff`) | `feat/t03-43-desktop-header` (`c716348`) | Pronto |
| 44 | [PR-T03-044](./PR-T03-044.md) | `DesktopNavigation` horizontal `48 px` | `feat/t03-43-desktop-header` (`c716348`) | `feat/t03-44-desktop-navigation` (`149c930`) | Pronto |
| 45 | [PR-T03-045](./PR-T03-045.md) | `InformativeBanner` estático (`04A`) | `feat/t03-44-desktop-navigation` (`149c930`) | `feat/t03-45-informative-banner` (`a1b2bcb`) | Pronto |
| 46 | [PR-T03-046](./PR-T03-046.md) | `AppShell` compartilhado e fachada `PlayerShell` | `feat/t03-45-informative-banner` (`a1b2bcb`) | `feat/t03-46-shared-appshell` (`931750f`) | Pronto |
| 47 | [PR-T03-047](./PR-T03-047.md) | Suíte unitária inicial do shell compartilhado | `feat/t03-46-shared-appshell` (`931750f`) | `feat/t03-47-desktop-shell-tests-audit` (`90e5999`) | Pronto |
| 48 | [PR-T03-048](./PR-T03-048.md) | Tokens Esmeralda Clássica, artes originais e handoff T4 (`cc9a292`) | `feat/t03-47-desktop-shell-tests-audit` (`90e5999`) | `feat/t03-48-emerald-tokens-assets` (`cc9a292`) | Pronto |
| 49 | [PR-T03-049](./PR-T03-049.md) | Header, Navegação Horizontal, Rodapé e `AppShell` Esmeralda | `feat/t03-48-emerald-tokens-assets` (`cc9a292`) | `feat/t03-49-emerald-header-nav-shell` (`d067c98`) | Pronto |
| 50 | [PR-T03-050](./PR-T03-050.md) | Banner panorâmico `EmeraldHeroBanner` | `feat/t03-49-emerald-header-nav-shell` (`d067c98`) | `feat/t03-50-emerald-hero-banner` (`fb98606`) | Pronto |
| 51 | [PR-T03-051](./PR-T03-051.md) | Busca, filtros, cards ilustrados e home Esmeralda (`/`) | `feat/t03-50-emerald-hero-banner` (`fb98606`) | `feat/t03-51-emerald-home-showcase` (`f04d2ec`) | Pronto |
| 52 | [PR-T03-052](./PR-T03-052.md) | Testes desktop `1024..1920 px`, screenshots, auditoria e bundle | `feat/t03-51-emerald-home-showcase` (`f04d2ec`) | `feat/t03-52-emerald-tests-audit-bundle` (`33ab6d6`) | Pronto |
| 53 | [PR-T03-053](./PR-T03-053.md) | Auditoria 05C, `Avatar` e header autenticado Esmeralda | `feat/t03-52-emerald-tests-audit-bundle` (`33ab6d6`) | `feat/t03-53-emerald-audit-consolidation` (`206482c`) | Pronto |
| 54 | [PR-T03-054](./PR-T03-054.md) | Navegação ativa e catálogo Esmeralda (`/catalog`) | `feat/t03-53-emerald-audit-consolidation` (`206482c`) | `feat/t03-54-emerald-nav-catalog` (`407def0`) | Pronto |
| 55 | [PR-T03-055](./PR-T03-055.md) | `PasswordInput`, `CheckboxField`, `Tabs` e `AuthLayout` | `feat/t03-54-emerald-nav-catalog` (`407def0`) | `feat/t03-55-emerald-form-primitives` (`0fea50b`) | Pronto |
| 56 | [PR-T03-056](./PR-T03-056.md) | Login Esmeralda (`/login`) com 9 estados e MFA | `feat/t03-55-emerald-form-primitives` (`0fea50b`) | `feat/t03-56-emerald-login-ux` (`74f370e`) | Pronto |
| 57 | [PR-T03-057](./PR-T03-057.md) | Cadastro sintético (`/register`) com termos e confirmação local | `feat/t03-56-emerald-login-ux` (`74f370e`) | `feat/t03-57-emerald-register-ux` (`3a0b510`) | Pronto |
| 58 | [PR-T03-058](./PR-T03-058.md) | Recuperação de acesso (`/recover`) com 6 estados e MFA | `feat/t03-57-emerald-register-ux` (`3a0b510`) | `feat/t03-58-emerald-recovery-ux` (`2f682c1`) | Pronto |
| 59 | [PR-T03-059](./PR-T03-059.md) | `AccountShell`, Perfil, Preferências, Idioma e Limites | `feat/t03-58-emerald-recovery-ux` (`2f682c1`) | `feat/t03-59-emerald-account-profile` (`48bb060`) | Pronto |
| 60 | [PR-T03-060](./PR-T03-060.md) | Segurança da conta (`/security`), TOTP e sessões ativas | `feat/t03-59-emerald-account-profile` (`48bb060`) | `feat/t03-60-emerald-account-security` (`3e9e810`) | Pronto |
| 61 | [PR-T03-061](./PR-T03-061.md) | Storybook local (`/storybook`) com 11 componentes e estados | `feat/t03-60-emerald-account-security` (`3e9e810`) | `feat/t03-61-emerald-storybook` (`1a2cce2`) | Pronto |
| 62 | [PR-T03-062](./PR-T03-062.md) | Auditoria read-only e proposta visual independente do Backoffice | `feat/t03-61-emerald-storybook` (`1a2cce2`) | `feat/t03-62-backoffice-audit-proposal` (`31b6efc`) | Pronto |
| 63 | [PR-T03-063](./PR-T03-063.md) | Testes 05C, `axe-core`, capturas `1024..1920`, vídeo e bundle | `feat/t03-62-backoffice-audit-proposal` (`31b6efc`) | `feat/t03-63-05c-tests-evidence-bundle` (`HEAD`) | Pronto |
| 64 | [PR-T03-064](./PR-T03-064.md) | Auditoria forense 06C, coordenação T2 (`06B`) e status de serviços | `core-zero-t03-shell-04a` (`a2f2c71`) | `feat/t03-64-security-audit-06c` (`d9ffac8`) | Pronto |
| 65 | [PR-T03-065](./PR-T03-065.md) | Isolamento `session_scope`, chaves JWT e cookies host-only | `feat/t03-64-security-audit-06c` (`d9ffac8`) | `feat/t03-65-session-cookie-isolation` (`9e1f824`) | Pronto |
| 66 | [PR-T03-066](./PR-T03-066.md) | MFA admin fail-closed, proteção `/api/v1/auth/*` e audience guard | `feat/t03-65-session-cookie-isolation` (`9e1f824`) | `feat/t03-66-admin-mfa-hardening` (`3590f3c`) | Pronto |
| 67 | [PR-T03-067](./PR-T03-067.md) | Isolamento de host, cookies `cz_player_*` e canal BFF no Player | `feat/t03-66-admin-mfa-hardening` (`3590f3c`) | `feat/t03-67-player-bff-host-isolation` (`600880a`) | Pronto |
| 68 | [PR-T03-068](./PR-T03-068.md) | Remoção de rotas `/player/*` e `/register` do Console Administrativo | `feat/t03-67-player-bff-host-isolation` (`600880a`) | `feat/t03-68-remove-player-from-backoffice` (`a42fdaf`) | Pronto |
| 69 | [PR-T03-069](./PR-T03-069.md) | Login administrativo isolado com MFA obrigatório e tema Slate | `feat/t03-68-remove-player-from-backoffice` (`a42fdaf`) | `feat/t03-69-admin-login-mfa-ui` (`3d0480a`) | Pronto |
| 70 | [PR-T03-070](./PR-T03-070.md) | Shell administrativo isolado e módulos read-only (`catalog`, `content`, `reports`) | `feat/t03-69-admin-login-mfa-ui` (`3d0480a`) | `feat/t03-70-backoffice-shell-readonly-modules` (`998ca63`) | Pronto |
| 71 | [PR-T03-071](./PR-T03-071.md) | Suítes atualizadas e `isolation-06c.test.ts` (13 vetores + audience guard) | `feat/t03-70-backoffice-shell-readonly-modules` (`998ca63`) | `feat/t03-71-security-tests-unit-integration` (`45c6a12`) | Pronto |
| 72 | [PR-T03-072](./PR-T03-072.md) | Validação E2E cross-origin (`:3302` vs `:3310`), `axe-core` AA e screenshots | `feat/t03-71-security-tests-unit-integration` (`45c6a12`) | `feat/t03-72-cross-origin-e2e-visuals` (`967d2aa`) | Pronto |
| 73 | [PR-T03-073](./PR-T03-073.md) | Ruleset Semgrep offline, sumário 06C, manifestos e bundle verificado | `feat/t03-72-cross-origin-e2e-visuals` (`967d2aa`) | `feat/t03-73-semgrep-manifests-bundle-06c` (`8f8419d`) | Pronto |
| 74 | [PR-T03-074](./PR-T03-074.md) | Worktree `07C` e auditoria de handoffs, ancestral e conflitos | `core-zero-t03-shell-04a` (`8f8419d`) | `feat/t03-74-integration-worktree-and-audit` (`bf50a57`) | Pronto |
| 75 | [PR-T03-075](./PR-T03-075.md) | Merge `--no-ff` do handoff `06D` do Terminal 4 | `feat/t03-74-integration-worktree-and-audit` (`bf50a57`) | `feat/t03-75-merge-t4-06d-handoff` (`0693aad`) | Pronto |
| 76 | [PR-T03-076](./PR-T03-076.md) | CSP estrita sem `unsafe-eval`, fallback SVG e claim `nbf` 06A | `feat/t03-75-merge-t4-06d-handoff` (`0693aad`) | `feat/t03-76-strict-csp-svg-fallback-and-auth-parity` (`717cf72`) | Pronto |
| 77 | [PR-T03-077](./PR-T03-077.md) | Shell responsivo unificado (`MobileHeader`, `MobileDrawer`, `MobileSafeArea`) | `feat/t03-76-strict-csp-svg-fallback-and-auth-parity` (`717cf72`) | `feat/t03-77-unified-responsive-shell` (`7b542b2`) | Pronto |
| 78 | [PR-T03-078](./PR-T03-078.md) | Palco `/simulation/[model]` com `EmeraldStageWorkspace` e remoção de legado | `feat/t03-77-unified-responsive-shell` (`7b542b2`) | `feat/t03-78-canonical-simulation-stage-unification` (`c0741b4`) | Pronto |
| 79 | [PR-T03-079](./PR-T03-079.md) | WCAG 2.5.3 header, E2E A–I, `axe-core` AA, 8 resoluções e vídeo | `feat/t03-78-canonical-simulation-stage-unification` (`c0741b4`) | `feat/t03-79-unified-e2e-and-visual-evidence` (`4cf8f00`) | Pronto |
| 80 | [PR-T03-080](./PR-T03-080.md) | Semgrep CSP, relatório 07C, manifestos `74..80` e bundle verificado | `feat/t03-79-unified-e2e-and-visual-evidence` (`4cf8f00`) | `feat/t03-80-semgrep-reports-manifests-bundle-07c` (`a69e661`) | Pronto |
| 81 | [PR-T03-081](./PR-T03-081.md) | Merge `--no-ff` `07D` (`ab9d660`), SDK `0.2.0` offline e CSP estrita | `feat/t03-80-semgrep-reports-manifests-bundle-07c` (`a69e661`) | `feat/t03-81-merge-t4-07d-and-sdk-020` (`434346b` + `73f828a`) | Pronto |
| 82 | [PR-T03-082](./PR-T03-082.md) | Scopes `07A`, `X-Core-Zero-Data-Source` `07B` e ajustes Backoffice | `feat/t03-81-merge-t4-07d-and-sdk-020` (`73f828a`) | `feat/t03-82-handoff-07a-07b-parity-and-backoffice-polish` (`fa04f6c`) | Pronto |
| 83 | [PR-T03-083](./PR-T03-083.md) | Auditoria de skills, skill local, `DESIGN.md` e 15 achados visuais | `feat/t03-82-handoff-07a-07b-parity-and-backoffice-polish` (`fa04f6c`) | `feat/t03-83-skills-audit-design-system-and-visual-audit` (`e6142d0`) | Pronto |
| 84 | [PR-T03-084](./PR-T03-084.md) | Tokens Esmeralda `globals.css`, DesktopHeader/Nav e EmeraldFooter | `feat/t03-83-skills-audit-design-system-and-visual-audit` (`e6142d0`) | `feat/t03-84-emerald-design-tokens-and-shell-refinement` (`6ed8eef`) | Pronto |
| 85 | [PR-T03-085](./PR-T03-085.md) | Refinamento Home, Catálogo (`Binomial` + skeletons), Wallet e Estúdio | `feat/t03-84-emerald-design-tokens-and-shell-refinement` (`6ed8eef`) | `feat/t03-85-home-catalog-studio-visual-refinement` (`1261d0e`) | Pronto |
| 86 | [PR-T03-086](./PR-T03-086.md) | E2E CSP estrita, `axe-core` AA e comparativos antes/depois `08C` | `feat/t03-85-home-catalog-studio-visual-refinement` (`1261d0e`) | `feat/t03-86-e2e-csp-visual-baselines-and-compare` (`8bbf31d`) | Pronto |
| 87 | [PR-T03-087](./PR-T03-087.md) | Semgrep duplo, relatório `08C`, manifestos `81..87` e bundle | `feat/t03-86-e2e-csp-visual-baselines-and-compare` (`8bbf31d`) | `feat/t03-87-qa-semgrep-manifests-and-bundle-08c` (`77dce9c`) | Pronto |
| 88 | [PR-T03-088](./PR-T03-088.md) | Merge `--no-ff` do handoff `08D.1` (`19a3443` / `PR-T04-094..100`) | `feat/t03-87-qa-semgrep-manifests-and-bundle-08c` (`77dce9c`) | `feat/t03-88-merge-t4-08d1-mobile-polish` (`6860ceb`) | Pronto |
| 89 | [PR-T03-089](./PR-T03-089.md) | AVIF/WebP canônicos, `100dvh`, `pixi/unsafe-eval` e batching na Roleta | `feat/t03-88-merge-t4-08d1-mobile-polish` (`6860ceb`) | `feat/t03-89-canonical-avif-webp-dvh-and-roulette-tbt` (`f4061b7`) | Pronto |
| 90 | [PR-T03-090](./PR-T03-090.md) | Render Pixi sob demanda, A11y AA, Lighthouse e evidências `08C.1` | `feat/t03-89-canonical-avif-webp-dvh-and-roulette-tbt` (`f4061b7`) | `feat/t03-90-canonical-lighthouse-and-mobile-evidence` (`57a116c`) | Pronto |
| 91 | [PR-T03-091](./PR-T03-091.md) | QA Semgrep duplo, relatório `08C.1`, manifestos `88..91` e bundle | `feat/t03-90-canonical-lighthouse-and-mobile-evidence` (`57a116c`) | `feat/t03-91-qa-report-manifests-and-bundle-08c1` (`99cf140`) | Pronto |
| 92 | [PR-T03-092](./PR-T03-092.md) | Validação somente-leitura com `:8180` (Hardened) e `:8181` (SimReport) | `feat/t03-91-qa-report-manifests-and-bundle-08c1` (`99cf140`) | `feat/t03-92-hardened-8180-8181-readonly-validation` (`HEAD`) | Pronto |
| 93 | [PR-T03-093](./PR-T03-093.md) | Simplifica Home Mobile First e extrai EmeraldModelCard | PR-T03-092 (`5979fc7`) | `11c-PR-T03-093` | Pronto |
| 94 | [PR-T03-094](./PR-T03-094.md) | Simplifica catálogo definitivo P07 | PR-T03-093 (`ee28ee1`) | `11c-PR-T03-094` | Pronto |
| 95 | [PR-T03-095](./PR-T03-095.md) | Adota fontes locais SIL-OFL-1.1 via next/font/local P09 | PR-T03-094 (`e72ed5e`) | `11c-PR-T03-095` | Pronto |
| 96 | [PR-T03-096](./PR-T03-096.md) | Extrai SimulationModelAnalytics para carregamento sob demanda P08 | PR-T03-095 (`adee6e1`) | `11c-PR-T03-096` | Pronto |
| 97 | [PR-T03-097](./PR-T03-097.md) | Adiciona modo simplificado em controles e resultado do palco | PR-T03-096 (`3d7841a`) | `11c-PR-T03-097` | Pronto |
| 98 | [PR-T03-098](./PR-T03-098.md) | Prioriza palco em ordem mobile first e alinha placeholders CLS | PR-T03-097 (`b16d60c`) | `11c-PR-T03-098` | Pronto |
| 99 | [PR-T03-099](./PR-T03-099.md) | Implementa Palco First e lazy analytics em /simulation/[model] | PR-T03-098 (`09e62a8`) | `11c-PR-T03-099` | Pronto |
| 100 | [PR-T03-100](./PR-T03-100.md) | Elimina CLS no Suspense do catálogo e adia EmeraldStateLab P05/P08 | PR-T03-099 (`1d12029`) | `11c-PR-T03-100` | Pronto |
| 101 | [PR-T03-101](./PR-T03-101.md) | Evita botão oculto em desktop nos filtros responsivos | PR-T03-100 (`2bbadfd`) | `11c-PR-T03-101` | Pronto |
| 102 | [PR-T03-102](./PR-T03-102.md) | Adiciona suite E2E simplification-11c, 112 screenshots e vídeo 11C | PR-T03-101 (`feb84f1`) | `11c-PR-T03-102` | Pronto |
| 103 | [PR-T03-103](./PR-T03-103.md) | Entrega relatório e evidências consolidadas da Missão 11C | PR-T03-102 (`db67714`) | `11c-PR-T03-103` | Pronto |
| 104 | [PR-T03-104](./PR-T03-104.md) | Registra manifestos PR-T03-093..104 e bundle verificado 11C | PR-T03-103 (`1cf7275`) | `11c-PR-T03-104` | Pronto |
| 105 | [PR-T03-105](./PR-T03-105.md) | Incorpora assets 2.5D/portfólio e pixi-lifecycle T4 10D | PR-T03-104 (`d951ff7`) | `11c1-PR-T03-105` | Pronto |
| 106 | [PR-T03-106](./PR-T03-106.md) | Incorpora Roleta 2.5D render-on-demand T4 10D | PR-T03-105 (`b21dce4`) | `11c1-PR-T03-106` | Pronto |
| 107 | [PR-T03-107](./PR-T03-107.md) | Incorpora Cilindros 2.5D com atlas único render-on-demand T4 10D | PR-T03-106 (`74eefd6`) | `11c1-PR-T03-107` | Pronto |
| 108 | [PR-T03-108](./PR-T03-108.md) | Aplica sombra D6, CoinFlip 3D e anti-spoiler no replay | PR-T03-107 (`a28c8e5`) | `11c1-PR-T03-108` | Pronto |
| 109 | [PR-T03-109](./PR-T03-109.md) | Incorpora PortfolioGameShell e cenários isolados T4 10D.1 | PR-T03-108 (`9d5e11c`) | `11c1-PR-T03-109` | Pronto |
| 110 | [PR-T03-110](./PR-T03-110.md) | Incorpora demos visuais isoladas Mines e Wheel T4 10D.1 | PR-T03-109 (`2f4f837`) | `11c1-PR-T03-110` | Pronto |
| 111 | [PR-T03-111](./PR-T03-111.md) | Incorpora demos visuais isoladas Crash e Jackpot T4 10D.1 | PR-T03-110 (`e72cc02`) | `11c1-PR-T03-111` | Pronto |
| 112 | [PR-T03-112](./PR-T03-112.md) | Cria registro separado /demos/[demo] e modal secundário no palco V1 | PR-T03-111 (`9a3ae23`) | `11c1-PR-T03-112` | Pronto |
| 113 | [PR-T03-113](./PR-T03-113.md) | Unifica 8 cards em Home e Catálogo distinguindo V1 de Demos | PR-T03-112 (`ed95c38`) | `11c1-PR-T03-113` | Pronto |
| 114 | [PR-T03-114](./PR-T03-114.md) | Ajusta contraste WCAG AA da badge Modelo V1 em EmeraldModelCard | PR-T03-113 (`1418ad3`) | `11c1-PR-T03-114` | Pronto |
| 115 | [PR-T03-115](./PR-T03-115.md) | Corrige role group em MinesVisualDemo para WCAG 1.3.1 AA | PR-T03-114 (`1deaf0f`) | `11c1-PR-T03-115` | Pronto |
| 116 | [PR-T03-116](./PR-T03-116.md) | Adiciona QA unit/E2E, FPS, 20 screenshots e vídeo da 11C.1 | PR-T03-115 (`f837029`) | `11c1-PR-T03-116` | Pronto |
| 117 | [PR-T03-117](./PR-T03-117.md) | Entrega relatório final da Missão 11C.1 | PR-T03-116 (`33fc442`) | `11c1-PR-T03-117` | Pronto |
| 118 | [PR-T03-118](./PR-T03-118.md) | Registra manifestos PR-T03-105..118 e bundle verificado 11C.1 | PR-T03-117 (`4580d73`) | `11c1-PR-T03-118` | Pronto |
| 119 | [PR-T03-119](./PR-T03-119.md) | Plinko/Limbo V1, CSPRNG ao vivo, /admin, áudio, VFX e 4 jogos arcade | PR-T03-118 (`d404487`) | `feat/t03-119-plinko-limbo-v1-stages` (`e54a7d2`) | Publicado (PR #31) |
