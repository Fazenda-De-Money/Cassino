# Arquitetura de Renderização Seletiva PixiJS v8 — Player Frontend (`09C`)

**Escopo:** Renderização client-side estritamente desacoplada para o Player Frontend (`apps/player`), sem lógica probabilística nem RNG local.

---

## 1. Matriz de Renderizadores por Modelo

| Modelo | Renderizador Padrão | Justificativa Técnica |
| :--- | :--- | :--- |
| `dice` | **SVG/CSS (`DiceRenderer`)** | Geometria discreta de 6 faces; `0 KB` de WebGL evita overhead em rota simples. |
| `coinflip` | **SVG/CSS (`CoinFlipRenderer`)** | Binário (`CARA`/`COROA`); transição CSS com suporte imediato a `reduced-motion`. |
| `roulette_eu` | **PixiJS v8 Lazy (`PixiRouletteCanvas`)** + SVG fallback | Roda de 37 setores com rotação suave `ease-out` sem near-miss e fallback automático para `RouletteRenderer`. |
| `slots_3x1` | **PixiJS v8 Lazy (`PixiSlotsCanvas`)** + SVG fallback | viewport de 3 colunas sincronizado exatamente à tira `SLOT_STRIP` sem pausas falsas de near-miss. |

---

## 2. Carregamento Lazy, Memória GPU e Ciclo de Vida

1. **Code Splitting:** `PixiRouletteCanvas` e `PixiSlotsCanvas` são carregados exclusivamente via `next/dynamic(..., { ssr: false })` e importação dinâmica `await import("pixi.js")` dentro de `useEffect`, garantindo **0 KB** de `pixi.js` no chunk inicial de `/` e rotas PAM.
2. **DPR Cap & FPS Limit:** `resolvePixiRuntimeConfig` limita `resolution = Math.min(devicePixelRatio || 1, 2)` e `app.ticker.maxFPS` em `60 FPS` (ou `30 FPS` sob modo econômico).
3. **Teardown Seguro (`pixi-lifecycle.ts`):** `createPixiTeardownController` trata race conditions caso o componente desmonte antes do `app.init()` resolver, executando `app.destroy({ removeView: true }, { children: true, texture: true, textureSource: true })` e removendo listeners.
4. **Resiliência & A11y:**
   - Listener `webglcontextlost` chama `event.preventDefault()` e ativa fallback automático para SVG acessível com `AlertBanner` explícito.
   - `<RendererErrorBoundary>` isola exceções WebGL sem derrubar o restante da página e oferece botão de recuperação (`Recarregar visualizador WebGL`).
   - `prefers-reduced-motion` alterna automaticamente para SVG/estado instantâneo (`SETTLED`).
   - Zero `Math.random()`, zero sprites externos de terceiros e zero alteração de probabilidades.
