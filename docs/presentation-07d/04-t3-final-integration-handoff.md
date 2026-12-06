# Handoff Final de Integração T4 -> T3 — Missão 07D (`PR-T04-093`)

## 1. Base T3/T4 e Propriedade Sem Conflito
- **Base T4 (Missão 07D):** `297ad6c` (`PR-T04-085`) -> `PR-T04-086..093` em `core-zero-t04-player-mobile`.
- **Estado observado do T3 (`core-zero-t03-shell-04a`):** `HEAD = 8f8419d` (`feat/t03-73-semgrep-manifests-bundle-06c`). Desde `a2f2c71`, as modificações do T3 ocorreram exclusivamente em `apps/backoffice/**`, mantendo **0 arquivos em conflito** em `apps/player/`.
- **Módulos de propriedade T4:** `apps/player/vendor/core-zero-consumer-lab-0.2.0.tgz`, `apps/player/package.json`, `apps/player/src/lib/presentation/**`, `apps/player/src/components/presentation-05d/**`, `apps/player/tests/{unit,e2e}/*07d*`, `docs/presentation-07d/**`. Inalterados: `next.config.ts`, `contracts/`, RNG, Financial Core e `:3002`.

## 2. Consumer SDK Offline (`@core-zero/consumer-lab@0.2.0`)
- Pacote oficial T2 vendored localmente em `apps/player/vendor/core-zero-consumer-lab-0.2.0.tgz` com SHA-256 verificado `4a07e6805a6907efdf68e646d4a4686e87590dea88ff271e4b6398561b13ccac` e referenciado via `"file:vendor/core-zero-consumer-lab-0.2.0.tgz"`.
- Ao integrar no workspace T3, usar `pnpm install --offline` padrão; **não** passar `--config.auto-install-peers=false`, para preservar `@testing-library/dom` exigido por `@testing-library/react@16.3.3`.

## 3. Migração Única para `StagePresentationSession`
- Removido o controlador duplicado `apps/player/src/lib/presentation/sdk-bridge/presentation-runtime.ts`.
- `use-consumer-runtime.ts` opera exclusivamente sobre `createStagePresentationSession` do `@core-zero/consumer-lab@0.2.0`, mantendo apenas um loop visual `rAF` via `subscribeProgress` (`playingRenderCount = 1`) e validação estrutural browser-safe sem `eval` via `createBrowserStructuralValidator()`.

## 4. Veredicto CSP P0 (`next.config.ts` Intacto)
- `apps/player/next.config.ts` permanece inalterado desde `b8dd3a5`, sem `'unsafe-eval'` no header `content-security-policy` (`default-src 'self'`).
- A importação `pixi.js/unsafe-eval` em `pixi.js@8.23.0` (`node_modules/pixi.js/lib/unsafe-eval/*.mjs`) contém `0` chamadas a `eval`/`new Function`, fornecendo polyfills estáticos para 5 geradores JIT do core WebGL. Resultado em runtime: **0 violações CSP** no SwiftShader e na GPU física AMD Radeon.

## 5. Rotas e Entradas dos Palcos
- Catálogo preview: `/mobile-shell-preview`.
- Palcos interativos: `/mobile-shell-preview/stage/{roulette_eu,slots_3x1,dice,coinflip}`.

## 6. Contratos Públicos Preservados (`FROZEN`)
- `CATALOG_V1`, `PRESENTATION_V1` e `DATA_SOURCE = SYNTHETIC_FIXTURE` preservados integralmente; adapters pós-revelação alinhados a `ReferencePixiStubAdapter` do T2 (sem lançamento de exceção pós-revelação em context loss).

## 7. Tokens Esmeralda e Motion Tokens
- Identidade **Esmeralda Clássica** (`globals.css` OKLCH dark/light) e tokens de `src/lib/motion/motion-tokens.ts` mantidos sem alterações visuais concorrentes e com bloqueio de efeitos compulsivos (`FORBIDDEN_MOTION_EFFECTS`).

## 8. Assets Locais
- Artes originais servidas localmente de `apps/player/public/art/emerald/*.jpg` (`hero-emerald`, `model-roulette`, `model-slots`, `model-dice`, `model-coin`) + emblemas vetoriais puros em `PIXI.Graphics` (sem emojis nos cilindros).

## 9. Fallbacks e Resiliência
- Recuperação automática para SVG/2.5D verificada em GPU AMD (`webglcontextlost` preserva desfecho `19:RED (WIN_RED)`), suporte integral a `prefers-reduced-motion` e limpeza de `window.__czActivePresentationResources === 0` ao desmontar.

## 10. Performance GPU / Software / SVG e Lazy Loading
- Home `/mobile-shell-preview` carrega em `919ms` com `pixiChunkLoaded = false`.
- AMD Radeon (`gl-egl`): `60.0 FPS` em `roulette_eu` e `slots_3x1` (`avgFrameTimeMs = 16.67`, `p95 = 16.7–16.8ms`).
- Software SwiftShader: `60.0 FPS` em Roleta/Slots/Dado e `52.6 FPS` em CoinFlip (`layoutCountDelta = 49` registrado como oportunidade futura).

## 11. Comandos de Verificação Pós-Integração (T3)
1. `cd apps/player && pnpm install --offline && pnpm typecheck && pnpm lint && pnpm test && pnpm build`
2. `./node_modules/.bin/playwright test --config playwright.presentation-07d.config.ts`
3. Regressões: `playwright.presentation-06d.config.ts`, `playwright.presentation-05d.config.ts`, `playwright.mobile-shell.config.ts`
4. SAST offline: `uvx --offline semgrep --config apps/player/.semgrep-player.yml apps/player/src/lib/presentation apps/player/src/components/presentation-05d apps/player/src/lib/motion`

## 12. Limitações Explícitas
- `MOBILE_PHYSICAL_DEVICE = NOT_VALIDATED` (`adb devices` sem aparelho conectado nesta estação).
- `CodeQL CLI = UNAVAILABLE` neste ambiente; SAST coberto offline por Semgrep (2 rulesets, 0 findings).

## 13. Ordem de Integração Local e Rollback
1. Importar bundle `core-zero-t04-mission07d.bundle` após validar SHA-256 (`git bundle verify`).
2. Fazer merge local de `feat/t04-93-t3-final-handoff-manifests-and-bundle` apenas no branch de integração T3 local, sem tocar em `apps/backoffice/**` nem em `next.config.ts`.
3. **Rollback imediato:** `git reset --hard <commit-t3-anterior>` e `pnpm install --offline` para restaurar a árvore anterior sem perda de dados.
