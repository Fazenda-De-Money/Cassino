# Pesquisa Técnica 08A — Player Frontend Foundation & Design System (Terminal 3)

Data: 2026-12-03
Escopo: Interface experimental destinada ao usuário final (`apps/player`, porta `127.0.0.1:3002`), independente do Back-Office (`apps/backoffice`, porta `127.0.0.1:3000`).
Regra de proveniência: **0 código, marca ou asset visual copiado sem licença compatível**. Projetos `NO_LICENSE`, `AGPL-3.0` e `FPUL` foram usados apenas para análise conceitual.

## 1. Análise dos 12 Repositórios Obrigatórios

| Repositório | Licença Real Verificada | Status / Origem | Código-Fonte Inspecionado | Incorporado / Descartado no CORE_ZERO |
| --- | --- | --- | --- | --- |
| `csimms3/steak` | `NO_LICENSE` (All rights reserved) | Clone local (`45de214961ef`) | `src/components/ui/GameShell.tsx`, `SeedPairPanel.tsx`, `Sidebar.tsx`, `Header.tsx`, `src/app/layout.tsx` | **PROIBIDO COPIAR**. Observado apenas o layout Next 16 + sidebar responsiva e exibição transparente de commit/seed pair. |
| `vfairgames/vfair-games` | `Apache-2.0` | Clone local (`ccdb1b2f8bbf`) | `apps/dice-web/src/app/query/dice-query-keys.ts`, `use-place-manual-bet.ts`, `apps/games-verification-web/` | Inspirou separação de `queryKeys` por domínio (TanStack Query) e rota dedicada de verificação matemática. |
| `Paidguy/casino` | `MIT` | Clone local (`0e2c5317d000`) | `App.tsx`, `components/Layout.tsx`, `pages/Roulette.tsx`, `pages/Statistics.tsx` | Observada navegação SPA simples; **lição negativa**: lógica matemática e estado no cliente foram rejeitados (no CORE_ZERO, Game Engine é autoritativo). |
| `andreivorobiev/virtual-casino-simulator` | `Apache-2.0` + `NOTICE` | Clone local (`7c2337706c5f`) | `web/views/verification.js`, `lobby.js`, `settings.js`, `contracts/` | Inspirou isolamento entre contratos, views de conta/verificação e limpeza de bearers transitórios da URL/histórico. |
| `phaserjs/phaser` | `MIT` (`v4.3.0`) | Clone local (`4fe048f027f7`) | `src/core/TimeStep.js`, `src/scale/ScaleManager.js` | **Descartado na 08A**: engine completa de loop/física (~1.2 MB+) excede a necessidade de apresentação vetorial pura e dificulta DOM/ARIA nativo. |
| `pixijs/pixijs` | `MIT` (`v8.23.0`) | Clone local (`5e6694b9b23b`) | `src/app/Application.ts`, `autoDetectRenderer.ts`, `src/accessibility/AccessibilitySystem.ts`, `GCSystem.ts` | **Mantido como caminho de upgrade lazy (`next/dynamic`)**: excelente WebGPU/WebGL + `AccessibilitySystem`, porém SVG/Canvas2D nativo resolve 08A com menor RSS/bundle e zero `webglcontextlost`. |
| `shadcn-ui/ui` | `MIT` | Referência de mercado / padrão local | Primitivas headless acessíveis com código de propriedade do projeto | Adotado padrão composicional de componentes próprios acessíveis (`aria-*`, `focus-visible`, variantes tipadas) sem dependência opaca. |
| `tailwindlabs/tailwindcss` | `MIT` (`v4.3.5` local) | Instalado localmente | `postcss.config.mjs` (`@tailwindcss/postcss`), `@import "tailwindcss"` | Adotado engine v4 com CSS custom properties semânticas OKLCH (`:root` dark-first + `[data-theme="light"]`). |
| `TanStack/query` | `MIT` | Stack 08A (`@tanstack/react-query`) | Separação server-state vs client-state, `staleTime`, estados loading/error | Adotado exclusivamente para dados assíncronos do cliente (`/api/catalog`, `/api/wallet`, `/api/history`, `/api/services/health`). |
| `pmndrs/zustand` | `MIT` | Stack 08A (`zustand`) | Store mínimo sem providers pesados para UI | Adotado exclusivamente para estado efêmero de UI (tema, drawer mobile, preferência reduzida de movimento, toasts). |
| `storybookjs/storybook` | `MIT` | Referência arquitetural | Formato CSF e preview isolado de UI | **Adiado (YAGNI na 08A)**: evitado para não duplicar servidor de build e consumo de memória/RSS local durante validação simultânea. |
| `microsoft/playwright` | `Apache-2.0` (`v1.52.0` local) | Instalado localmente | `playwright.config.ts` multi-contexto + Chromium headless | Adotado para suíte E2E de fluxos críticos, responsividade desktop/mobile, acessibilidade e captura de screenshots locais. |

## 2. Aproveitamento das Pesquisas Anteriores do Terminal 1

Consultados os artefatos locais do Terminal 1 (`core-zero-financial-core-wt-07c/docs/research/07c/terminal-03-frontend-upgrades.md` e `core-zero-research/licenses/license-provenance-audit.md`):

- Confirmada a matriz de licenças para os repositórios clonados (`Apache-2.0` em `vfair-games` e `virtual-casino-simulator`; `MIT` em `Paidguy/casino`, `phaser`, `pixijs`; `NO_LICENSE` em `csimms3/steak`).
- Adotada a fronteira BFF `server-only` garantindo **zero segredos no navegador**, formatação exata de `FCRED` via inteiros (`int64` / `BigInt`, 100 minor units = 1,00 FCRED) e carregamento lazy no Simulation Stage.
- Divergência justificada em relação à sugestão 07C sobre autenticação: em vez de introduzir Ory Kratos + OpenFGA (fora do escopo da 08A e que criaria uma segunda base de usuários), `apps/player` reutiliza 100% o PAM existente da Missão 03/07A em `127.0.0.1:3000` via proxy server-side BFF com cookies `HttpOnly` e CSRF, mantendo fonte única de usuários e permissões.

## 3. Contratos Reais Verificados Localmente

1. **PAM / Back-Office (`127.0.0.1:3000`)**: rotas `/api/v1/auth/*` e `/api/v1/pam/*` usando cookies `igc_access`, `igc_refresh`, `igc_csrf` + checagem `Origin`/`Host` + header `x-csrf-token`.
2. **Financial Core (`127.0.0.1:8080`)**: consultado **apenas server-side** pelo BFF com HS256 JWT (`iss="core-zero-pam"`, `aud="core-zero-financial-core"`, `sub=actor.id`, `role="player"`).
3. **Game Engine (`127.0.0.1:8081`)**: `core-zero-t02-game-engine/api/game-engine-openapi.yaml` expõe `GET /healthz`, `GET /readyz`, `GET /v1/models` (modelos `coinflip`, `dice`, `roulette_eu`, `slots_3x1` em `v1.0.0`), `POST /v1/verify`. Resultados observados estatísticos publicados em `docs/probabilities.md` (`PCG64` 10M e `Go CSPRNG` 100k).
4. **Payment Simulator (`127.0.0.1:8082`)**: Fastify expõe `GET /health` (não `/healthz`, corrigindo a sonda antiga que supunha `/healthz`).

## 4. Decisões Arquiteturais da Missão 08A

- **Design System próprio (`CORE_ZERO`)**: dark-first (`oklch`), contraste WCAG AA `>= 4.5:1`, tipografia legível fora da monocultura Inter/Geist, foco visível, `prefers-reduced-motion`, sem elementos manipulativos.
- **Game Rendering SDK**: POCs vetoriais/Canvas2D puras em camada de apresentação desacoplada (`PresentationRendererContract`), sem dependência de 1 MB+ e sem qualquer lógica de RNG/probabilidade no cliente.
- **Estado offline honesto**: serviços fora do ar nunca resultam em saldo `0` ou estatísticas inventadas; estados `NOT_CONFIGURED`, `UNAVAILABLE`, `DOCUMENTED_FIXTURE` e `THEORETICAL` ficam sempre explícitos na UI.
