# Handoff Incremental para Terminal 3 — Missão 08D.1 (`PR-T04-094..100`)

- **Worktree de origem (T4):** `core-zero-t04-player-mobile`
- **Base SHA:** `ab9d660` (`PR-T04-093`, fechamento 07D) · **Branch final:** `feat/t04-100-3d-spec-security-handoff-manifests-bundle`
- **Worktree integradora observada (T3):** `core-zero-t03-unified-07c` em `77dce9c` (preservada intacta; zero modificações realizadas pelo T4).
- **Novas dependências npm:** **nenhuma (`0`)**. (`motion` e `Three.js` NÃO foram instalados.)

## 1. Mapa de Arquivos Alterados (vs `ab9d660`)

### Sem sobreposição com `core-zero-t03-unified-07c` (`77dce9c`) — Merge limpo direto
- `apps/player/src/app/error.tsx` & `apps/player/src/app/not-found.tsx` (`min-h-[100dvh]`)
- `apps/player/src/app/login/page.tsx` & `apps/player/src/app/register/page.tsx` (`autoComplete`, `inputMode="numeric"`, `min-h-12`)
- `apps/player/src/components/ui/FormFields.tsx` (`min-h-12`, `text-base` `16px`, `touch-manipulation`, `scroll-mb-24`)
- `apps/player/public/art/emerald/opt/*.{avif,webp}` (20 variantes responsivas; JPGs originais intactos)
- `apps/player/playwright.mobile-08d1.config.ts`, `apps/player/tests/e2e/mobile-polish-08d1.spec.ts`, `apps/player/tests/unit/mobile-native-and-coinflip-08d1.test.tsx`
- `.agents/skills/core-zero-{mobile-native,motion-engineering,visual-qa,pixi-rendering}/SKILL.md`
- `docs/mobile-polish-08d1/**` e `docs/pending-prs/terminal-04-mobile/PR-T04-094..100.md`

### Sobreposição esperada com `core-zero-t03-unified-07c` (`8f8419d..77dce9c`)
1. **`apps/player/src/app/layout.tsx` e `apps/player/src/app/mobile-shell-preview/layout.tsx`:** imports de CSS (`mobile-safe-area`, `motion-tokens`, `presentation-stage-05d`) já alinhados ao T3; adicionar apenas `viewportFit: "cover"` e `themeColor` dark/light.
2. **`apps/player/src/app/globals.css`:** regras base para toque (`touch-action: manipulation`, `-webkit-tap-highlight-color: transparent`, `scroll-margin-bottom: 96px`).
3. **`apps/player/src/styles/mobile-safe-area.css` & `apps/player/src/styles/motion-tokens.css`:** tokens compositor-only (`transform, opacity`), `.cz-coin-scene`/`.cz-coin-body`/`.cz-coin-face`, isolamento de `:hover` em `@media (hover: hover) and (pointer: fine)`, `user-select: text` em `[data-copyable="true"]`/`[data-testid="presented-outcome-value"]`.
4. **`apps/player/src/components/layout/mobile/`** (`EmeraldCategoryRail.tsx`, `EmeraldMobileHero.tsx`, `EmeraldMobileShowcase.tsx`, `emerald-mobile-data.ts`, `useModalAccessibility.ts`): `<picture>` AVIF/WebP, `fetchPriority="high"` na hero LCP, `min-h-12` em CTAs, retorno de foco sincronizado + `visualViewport` scroll para teclado mobile.
5. **`apps/player/src/components/presentation-05d/`** (`EmeraldParameterPanel.tsx`, `EmeraldReplayAndExplanation.tsx`, `models/EmeraldCoinStage.tsx`, `lib/motion/motion-tokens.ts`): `min-h-12` nos botões principais, `data-copyable="true"` no outcome e **CoinFlip 3D compositor-only** (`60 FPS` GPU AMD, `layoutCountDelta 49 -> 3..5`).

## 2. Recomendações Pontuais no Shell T3 (Não Editado pelo T4)

- Em `apps/player/src/components/layout/PlayerShell.tsx` linha `122`, atualizar `min-h-screen` para `min-h-[100dvh]` ao integrar na `unified-07c`.
- Home `/` e `/catalog` oficiais não foram alteradas pelo T4 para evitar colisão simultânea com T3.

## 3. Ordem de Integração e Verificações Obrigatórias no T3

1. Integrar primeiro o fechamento `07D` (`..ab9d660`), caso ainda pendente na branch destino.
2. Aplicar os commits de `ab9d660..HEAD` (`PR-T04-094`..`100`), mantendo o `<picture>` + CSS compositor-only e tokens sem remover `'none'`/`viewport-fit=cover` nem reintroduzir `blur()`/`unsafe-eval`.
3. Verificar após merge em `apps/player`:
   - `pnpm typecheck && pnpm lint && pnpm test && pnpm build` (`22/22` Vitest, `76/76` testes, `0` warnings).
   - `./node_modules/.bin/playwright test -c playwright.mobile-08d1.config.ts`
   - `./node_modules/.bin/playwright test -c playwright.presentation-07d.config.ts` (confirma `Axe light 390x844` e GPU AMD `60 FPS`).
   - `uvx --offline semgrep --config .semgrep-player.yml src/` (`0 findings`).
