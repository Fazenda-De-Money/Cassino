# 14 — Roteiro Incremental de Implementação (`Clean-Room` Esmeralda)

> **Escopo atual (`MISSION_TYPE = FRONTEND_RESEARCH`):** Nenhum código executável foi alterado nesta missão. Este roteiro organiza a futura execução após aprovação do operador, preservando `SDK 0.2.0`, `EventBook V1` e CSP estrita.

## Fases Incrementais Propostas (Estimativa Total: ~1 tarde / 5 PRs pequenas)

1. **PR-1 — Consolidação de Palco & Eliminação de Redundância (~45 min):**
   - Em `PortfolioGameShell` + `CanonicalPortfolioStage` (modo `slots_3x1`), remover a caixa de texto duplicada abaixo do canvas em `EmeraldSlotsPixi`, unificando a mensagem no `portfolio-outcome-bar` (`min-h-[52px]`, `CLS = 0`).
   - Aumentar o viewport do palco em mobile (`~280px–310px` de altura) com fundo cenográfico central em `>= 768px`.

2. **PR-2 — Novo Atlas `symbols-v2-25d.webp` & Moldura Chanfrada (`slot-bezel-25d.webp`) (~1h 15min):**
   - Produzir 6 símbolos Esmeralda Clássica em alta definição (`160x160` por célula, silhueta limpa sem sub-texto pequeno) + estado pré-borrado vertical opcional no mesmo atlas (`1` única textura `<= 80 KB`).
   - Separar camada frontal de moldura dourada (`L4_goldBezelFrame`) sobrepondo a janela mascarada para eliminar qualquer recorte aparente.

3. **PR-3 — Dimming Neutro + Overshoot Elástico Sincronizado ao `EventBook V1` (~45 min):**
   - Aplicar `alpha = 0.45` nos símbolos não participantes quando `won === true` e brilho radial dourado sutil nas posições destacadas por `highlightOp.targets`.
   - Adicionar `easeOutBack` (`4–6px`) nos últimos `180ms` da parada sequencial respeitando `reducedMotion` (`0` overshoot em modo reduzido).

4. **PR-4 — Mascote Autoral Modular Esmeralda (`L1_mascotContainer`) (~1h):**
   - Criar personagem autoral Esmeralda Clássica (ex.: Lince/Guardião em joalheria e latão) fatiado em `1` único atlas modular (`<= 512x512` WebP).
   - Rig hierárquico em `PIXI.Container` com aceno discreto durante `PLAYING` e apontamento em `COMPLETED`, mantendo `idleDraws = 0` em repouso.

5. **PR-5 — Polimento Deck Inferior Circular + QA Regressivo 5 Viewports + Semgrep (~45 min):**
   - Destacar o CTA principal central no estilo ergonômico de zona do polegar, rodar Vitest, Playwright (5 viewports + `axe-core` WCAG AA dark/light), Lighthouse Mobile e Semgrep offline.
