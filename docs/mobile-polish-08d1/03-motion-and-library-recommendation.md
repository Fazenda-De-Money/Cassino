# Sistema de Motion e Recomendação de Biblioteca — Missão 08D.1 (`PR-T04-097`)

## 1. Estratégia Aplicada nesta Fase 1 (CSS + Web Animations API)
- **Zero nova dependência de runtime:** todas as melhorias da Fase 1 utilizam tokens CSS em `src/styles/motion-tokens.css` (`--cz-ease-drawer`, `--cz-scale-press: 0.97`, hover isolado em `@media (hover: hover)`) e o utilitário compositor-only `runCompositorAnimation` via Web Animations API (`src/lib/motion/motion-tokens.ts`).
- **Propriedades permitidas:** estritamente `transform` (`translate3d`, `scale3d`, `rotateY`) e `opacity`, com cancelamento imediato (`Animation.cancel()`) quando o usuário interrompe a interação e bypass automático sob `prefers-reduced-motion` ou `data-reduced-motion="true"`.
- **Proibições preservadas:** `FORBIDDEN_MOTION_EFFECTS` mantém bloqueados `near_miss`, `false_outcome`, `disproportionate_confetti`, `urgency_countdown`, `auto_play_rounds` e `loss_chasing_stimuli`.

## 2. Critério e Recomendação para a Próxima Fase (Biblioteca Única)
- **Quando permanecer apenas em CSS/WAAPI:** microinterações (`hover`, `:active`), rotação 3D de palco (`CoinFlip`), transições simples e skeleton pulse.
- **Quando adotar biblioteca única na Fase 2:** se aprovada a entrada de `MobileDrawer` / `MobileFilterSheet` com **arraste físico contínuo (`drag`), snap por velocidade, `AnimatePresence` na desmontagem e `layoutId` nos chips do Catálogo**, recomenda-se exclusivamente **`motion` (`motiondivision/motion` v15, MIT, com `LazyMotion` + `<MotionConfig reducedMotion="user">`)**.
- **Descartadas definitivamente para evitar redundância/CSP/licença:** `GSAP`, `React Spring`, `Anime.js`, `lottie-web` e `tsParticles`.
