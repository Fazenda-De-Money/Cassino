# Relatório de Entrega — Missão 08C (Direção Artística Esmeralda & Integração Final)

- **Worktree:** `/home/curto-circuito/Documentos/DEV/core-zero-t03-unified-07c`
- **Base:** `a69e661` (`PR-T03-080`) · **Handoffs incorporados:** `07a-hardened-core-handoff.md` (`T1`), `07b-sdk-distribution.md` & `07b-studio-readonly-handoff.md` (`T2`), `04-t3-final-integration-handoff.md` (`T4`, `ab9d660`)
- **Política:** `LOCAL_ONLY = TRUE` · `REAL_MONEY_ENABLED = FALSE` · `REMOTE_PUBLICATION_ALLOWED = FALSE` · `REMOTE_DEPLOYMENT_ALLOWED = FALSE`

## 1. Consolidação Técnica, CSP Estrita e SDK `0.2.0`

- **SDK oficial verificado:** `@core-zero/consumer-lab@0.2.0` instalado offline de `apps/player/vendor/core-zero-consumer-lab-0.2.0.tgz` (`SHA-256 4a07e6805a6907efdf68e646d4a4686e87590dea88ff271e4b6398561b13ccac`), removendo `presentation-runtime.ts` duplicado.
- **Auditoria real do `pixi.js/unsafe-eval`:** inspeção direta de `apps/player/node_modules/pixi.js/lib/unsafe-eval/` confirmou `0` ocorrências de `eval(` ou `new Function`; trata-se de polyfill estático para os geradores GL do `pixi.js@8.23.0`.
- **CSP estrita preservada:** `apps/player/next.config.ts` permanece sem `'unsafe-eval'` (`default-src 'self'`). Roleta (`roulette_eu`) e Cilindros (`slots_3x1`) operam com `pixi.js/unsafe-eval` restrito apenas aos 2 componentes Pixi, `0` erros CSP em runtime e fallback SVG/DOM determinístico preservado (manual, `webgl_unavailable` em headless sem GPU e `webglcontextlost`).
- **Paridade T1 (`07A`) e T2 (`07B`):** `apps/backoffice/src/lib/financial-core/client.ts` alinha scopes `wallet:read`, `wallet:entries:read`, `ledger:tx:read`, `reservation:read`, `audit:read`, `reconcile:read`, `metrics:read`; `apps/player/src/lib/server/sim-report-client.ts` lê `X-Core-Zero-Data-Source` (`LIVE_READ_ONLY` / `SYNTHETIC_FIXTURE` / `UNAVAILABLE`).

## 2. Skills Auditadas e Especificação Artística

- **Auditadas (sem instaladores):** `pbakaus/impeccable` (Apache-2.0), `Leonxlnx/taste-skill` (MIT), `emilkowalski/skills` (MIT), `vercel-labs/agent-skills` (MIT) e `vercel-labs/web-interface-guidelines` (MIT) -> [skills-audit-08c.md](./skills-audit-08c.md).
- **Skill local adaptada:** `.agents/skills/core-zero-emerald-art-direction/SKILL.md`.
- **Especificação visual:** [DESIGN.md](./DESIGN.md) (11 seções cobrindo identidade Esmeralda Clássica, paleta dark/light, tipografia Ubuntu/Mono, superfícies, bordas, sombras, espaçamento, ilustrações, interações, responsividade, transparência controlada e materialidade).
- **Auditoria visual e 15 problemas corrigidos:** [08c-visual-audit.md](./08c-visual-audit.md), mantendo `0` linhas modificadas em `apps/player/src/components/layout/mobile/` (ownership T4 preservado).

## 3. Alterações Próprias (`08C`) vs Alterações Herdadas (`07D`)

| Origem | Commits / Escopo | Conteúdo |
| --- | --- | --- |
| **Herdado T4 (`07D`)** | Merge `--no-ff` `434346b` (`feat/t04-93-t3-final-handoff-manifests-and-bundle`, `ab9d660`) | SDK `0.2.0` em `vendor/`, `StagePresentationSession`, vetores `PIXI.Graphics` em Roleta/Cilindros, ativos/métricas `docs/presentation-07d/`, `PR-T04-086..093`. |
| **Próprio T3 (`08C`)** | `73f828a`, `fa04f6c`, `e6142d0`, `6ed8eef`, `1261d0e`, `8bbf31d`, `PR-T03-087` (`<= 268` linhas/commit) | Integração `07D` sem `unsafe-eval` no header CSP, paridade scopes `07A` + `X-Core-Zero-Data-Source` `07B`, `skills-audit-08c.md` + `DESIGN.md` + `08c-visual-audit.md`, refinamento tokens/Header/Subnav/Footer/Home/Catálogo/Skeletons/Wallet/Estúdio/Backoffice, E2E + `11` PNGs Before/After + `6` comparativos em `docs/design/screenshots/08c/`. |

## 4. QA, Segurança, Dados Reais vs Fixtures vs Indisponíveis

- **URLs vivas preservadas/integradas:** `http://player.localhost:3402` (`HTTP 200`), `http://admin.localhost:3410` (`HTTP 200`); `:3000`, `:3002`, `:3302`, `:3310`, `:4174`, `:8080`, `:8082` preservadas intactas.
- **Reais:** PAM `:3410`, MFA TOTP admin, cookies host-only (`cz_player_*`/`cz_admin_*`), CSRF, BFFs separados, ledger `:8080` e payments sim `:8082` quando ativos, WebGL AMD Radeon físico em `presentation-07d.spec.ts` (`6.1s`).
- **Com fixtures:** apresentações determinísticas dos 4 modelos (`SYNTHETIC_FIXTURE`), métricas 09B (`DOCUMENTED_FIXTURE`) e `FCRED` fictício no Estúdio/Histórico/Carteira.
- **Indisponíveis:** `:8081` (game-engine HTTP offline), `:8181` (sim-report HTTP offline), `:8180` (07A experimental parado nesta estação), `codeql` (`NOT_INSTALLED`), dispositivo móvel físico USB (`adb`), e Three.js/Motion/GSAP/Anime.js/React Spring (não instalados conforme limite da missão).
- **Checks finais:** `apps/backoffice` (`lint`, `typecheck`, `12/12` arquivos `53 passed | 3 skipped` em `financial-core-live.test.ts`, `build` `69` rotas); `apps/player` (`lint`, `typecheck`, `23/23` arquivos `84/84 passed`, `build` `49` rotas); Semgrep `semgrep-t03-isolation.yml` (`10` regras, `0` achados) e `.semgrep-player.yml` (`4` regras ts aplicáveis, `0` achados); Playwright `:3402`/`:3410` (`15/15 passed` nas 6 suítes + `2/2` em `art-direction-08c.spec.ts` pós-ajuste de captura). Em `presentation-07d.spec.ts` sobre `:3304`, GPU real AMD WebGL passou (`1/1`), SwiftShader ficou em `51.6 FPS` (< `55` por contenção paralela no momento) e `Axe light 390x844` apontou transição de badge no preview isolado do T4.
