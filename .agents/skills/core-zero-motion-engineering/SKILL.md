---
name: core-zero-motion-engineering
description: Regras de movimento compositor-only, tokens Esmeralda, CSS/WAAPI e proteção reduced-motion no CORE_ZERO.
---
# CORE_ZERO Motion Engineering

## Objetivo
Entregar transições calmas, táteis e a `60 FPS` usando apenas propriedades do compositor (`transform` e `opacity`), sem layout thrash nem efeitos compulsivos.

## Quando utilizar
Ao ajustar tokens de movimento, animar botões, drawers, sheets, estados de apresentação ou loops `rAF` dos palcos.

## Regras obrigatórias
- **Hierarquia:** Respeitar integralmente `FORBIDDEN_MOTION_EFFECTS` em `motion-tokens.ts`: proibido `near_miss`, `false_outcome`, `disproportionate_confetti`, `urgency_countdown`, `auto_play_rounds` e `loss_chasing_stimuli`.
- **Compositor estrito:** Animar somente `transform` (`translate3d`, `scale`, `rotateY`) e `opacity`. Nunca mutar `width`, `height`, `top`, `left` ou `textContent` por frame em loop `rAF`.
- **CSS & WAAPI primeiro:** Preferir CSS transitions/keyframes e Web Animations API (`element.animate`) em vez de novas dependências; manter uma única recomendação futura (`motion` com `LazyMotion`) se gestos complexos forem aprovados na Fase 2.
- **Interrupção imediata:** Animações acionadas por interação devem cancelar execuções anteriores no mesmo alvo (`Animation.cancel()`).
- **Reduced motion universal:** Honrar `@media (prefers-reduced-motion: reduce)` e `[data-reduced-motion="true"]`, reduzindo animações para transição instantânea equivalente em conteúdo e desfecho.

## Exemplos
- **Cara ou Coroa 60 FPS:** Duas faces SVG pré-renderizadas com `backface-visibility: hidden` dentro de container `transform-style: preserve-3d`, girando apenas com `translate3d(...) rotateY(...)`.
- **Press feedback:** `:active:not(:disabled) { transform: scale(var(--cz-scale-press)); transition-duration: var(--cz-motion-press); }`.

## Erros comuns
- Trocar `textContent` dentro de `requestAnimationFrame` (dispara recalc/layout em todo ciclo).
- Usar `transition: all` em cards/botões ou `blur()` animado em GPUs móveis intermediárias.

## Critérios de aceite
- `FPS >= 58` (meta `60 FPS`) e `layoutCountDelta <= 10` durante execução do palco em `390x844`.
- `playingRenderCount <= 4` (meta `1`) durante todo o estado `PLAYING`.

## Checklist
- [ ] Apenas `transform` e `opacity` animados?
- [ ] Zero mutação de DOM text/size em `rAF`?
- [ ] `prefers-reduced-motion` e `data-reduced-motion="true"` testados?
- [ ] Animação interrompe ao cancelar, pular ou pausar?

## Proveniência das referências
- `emilkowalski/skills` (`skills/{animate,animation-performance,animation-vocabulary,apple-design}/SKILL.md`, `performance-cheatsheet.md`, commit `f2a50de0df`, `MIT`).
- `pbakaus/impeccable` (`reference/{animate,optimize}.md`, commit `63469aab28`, `Apache-2.0`).
- `vercel-labs/agent-skills` (`skills/react-view-transitions/SKILL.md`, commit `5a37a6329f`, `MIT`).
