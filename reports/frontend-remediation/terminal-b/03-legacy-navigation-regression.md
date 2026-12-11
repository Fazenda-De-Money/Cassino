# Eliminação do Layout Legado na Navegação dos Jogos (`TB-HIGH-001`)

## Contrato Centralizado (`Commit 110b53cc` & `Commit 34ca2a18`)

- Módulo: `apps/player/src/lib/navigation/game-return.ts` e hook `use-game-return.ts`.
- `resolveGameReturn(raw, fallback = "/catalog")`:
  - Preserva rotas canônicas com query string (`/catalog?cat=slots`, `/favorites`, `/recent`, `/`).
  - Traduz rotas legadas (`/profile` -> `/account/profile`, `/settings` -> `/account/preferences`).
  - Bloqueia esquemas externos (`https://`, `//`, `/\`, `javascript:`, null bytes) e prefixos excluídos (`/mobile-shell-preview`, `/jogos`, `/demos`, `/simulation`, `/design-lab`, `/auth-preview`, `/api`, `/login`).

## Jogos Atualizados

1. `JadeHareExperience.tsx` (`/demos/jade-hare`) — substituídos os 2 links fixos `/mobile-shell-preview/game-lab-13d2` por `useGameReturnHref()`.
2. `ObsidianBullExperience.tsx` — substituído link fixo `/mobile-shell-preview/game-lab-13d2` por `useGameReturnHref()`.
3. `ObsidianBullOfficialGame.tsx` (`/demos/obsidian-bull`) — `href={returnHref}`.
4. `ImperialTigerOfficialGame.tsx` (`/demos/imperial-tiger`) — `href={returnHref}`.
5. `GuardianLynxExperience.tsx` (`/demos/guardian-lynx`) — `href={returnHref}`.
6. `PortfolioGameShell.tsx` (`/demos/mines`, `/demos/wheel`, `/demos/jackpot`, mantendo `CrashVisualDemo.tsx` intocado por pertencer ao Terminal A) — `href={backHref ?? returnHref}`.
7. `EmeraldStageWorkspace.tsx` (`/simulation/*`) — `catalogHref={embedded ? returnHref : "/mobile-shell-preview"}`.
8. `ArcadeGameFrame.tsx` (`/jogos/arcade/*`) — botão `"Voltar"` usa `useGameReturnHref()` com altura tátil `min-h-11` (44px).
9. `AviadorEsmeraldaGame.tsx` (`/jogos/aviador-esmeralda`) — `data-testid="aviador-back"` usa `useGameReturnHref()`.

## Resultados de Teste (`TEST-01`..`TEST-10`)

- Vitest: `tests/unit/game-return.test.ts` — **20/20 testes passando**.
- Playwright no Player (`:3522`):
  - Clique real em `a[aria-label="Voltar"]` de `/demos/jade-hare?from=%2Fcatalog%3Fcat%3Dslots` -> aterrissou em `/catalog?cat=slots`.
  - Guardião Open Redirect (`?from=https://evil.example/`) em `/demos/obsidian-bull` -> `href === "/catalog"`.
  - Refresh em `/demos/imperial-tiger?from=%2Ffavorites` -> manteve `href === "/favorites"`.
  - `/demos/guardian-lynx?from=%2Frecent` -> `href === "/recent"`.
  - `/jogos/aviador-esmeralda?from=%2Fcatalog` -> `href === "/catalog"`.
  - `/simulation/coinflip?from=%2F` -> `href === "/"`.
  - `/demos/mines?from=%2Fcatalog` -> `href === "/catalog"`.
  - Botão Voltar do navegador (`page.goBack()`) -> retornou a `/catalog`.
  - Redirects `/profile` -> `/account/profile` e `/settings` -> `/account/preferences` validados.
