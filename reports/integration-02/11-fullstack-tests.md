# 11 — Testes obrigatórios no HEAD integrado

Todos executados nesta missão, sobre o código final (`d0fcc37f`). Nenhum resultado foi transportado de outra branch, e **testes ignorados não foram contados como aprovados**.

| Suíte | Comando / ferramenta | Aprovados | Falhas | Ignorados |
|---|---|---|---|---|
| Player typecheck | `tsc --noEmit` | OK | 0 | — |
| Player lint | `eslint` | OK (0 erros) | 0 | — |
| Player build | `next build` (produção) | OK | 0 | — |
| Player Vitest | `vitest run` (61 arquivos) | 223 | 0 | 0 |
| Backoffice typecheck | `tsc --noEmit` | OK | 0 | — |
| Backoffice lint | `eslint` | OK (0 erros, 11 avisos `no-img-element` pré-existentes) | 0 | — |
| Backoffice build | `next build` | OK | 0 | — |
| Backoffice Vitest | `vitest run` (16 arquivos, inclui 9 de F03-OPS-01) | 74 | 0 | 3 (live FC, executados abaixo) |
| Backoffice ↔ FC live | `RUN_LIVE_FC_TESTS=1` | 3 | 0 | 0 |
| Financial Core | `go vet` + `go test -race -count=1 -v ./...` | 157 | 0 | 0 |
| Game Engine (módulo raiz) | `go vet` + `go test -race -count=1 -v` | 175 | 0 | 0 |
| HTTP de segurança | `smoke.mjs` | 52 | 0 | — |
| F03-OPS-01 ao vivo (produção sem seed) | `f03live.mjs` | 6 | 0 | — |
| Módulos do Backoffice ao vivo + maker-checker | `bomods.mjs` | 31 | 0 | — |
| Playwright full-stack (Chrome) | `e2e.mjs` (5 vídeos) | 28 | 0 | — |
| axe-core × 10 viewports | `vp.mjs` | 60 | 0 | — |
| Carteira (estados de UI) | `walletui.mjs` | 12 | 0 | — |
| Jogos disponíveis / bloqueados | `games.mjs`, `blocked.mjs` | 15 / 14 | 0 | — |
| SSR | `curl` do HTML inicial | 8 rotas | 0 | — |
| Lighthouse mobile 13.8.0 | Home / Catálogo / Login | 99 / 100 / 100 | — | — |
| Performance mobile (mediana de 5) + INP | `vp.mjs`, `inp.mjs` | 3 rotas | 0 | — |
| Backup/restore PostgreSQL | `pg_dump`/`pg_restore` + diff | exato | 0 | — |
| Supply chain | 12 ferramentas (relatório 05) | limpo | 0 | — |

**Não executados (indisponíveis, sem fonte autorizada):** CodeQL, OWASP ZAP, `pg_prove`, Squawk.
