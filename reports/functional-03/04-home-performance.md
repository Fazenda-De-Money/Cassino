# 04 — Performance da Home Mobile (`/`)

## Causa-Raiz (`F02B-PERF-001`)
1. Bailout SSR em `CanonicalFrame` atrasava `<h1>` e Hero até execução completa do bundle JS (`3244 ms`).
2. `HeroCarousel` montava todos os 4 slides no DOM inicial (incluindo backdrops de 51–94 KB dos slides ocultos e capas secundárias) e usava única string `hero-mobile-768.webp` sem `srcSet` responsivo `390w/768w`.

## Correções Aplicadas
- SSR completo no HTML inicial após remoção do bailout de `CanonicalFrame` / `LabProvider`.
- `HeroCarousel.tsx`: montagem de mídia apenas no slide ativo/transição (`state !== "idle"`), `<source media="(max-width: 767px)" srcSet="/art/editorial/home/hero-mobile-390.webp 390w, /art/editorial/home/hero-mobile-768.webp 768w" sizes="100vw" />` com `fetchPriority="high"` e `decoding="sync"`.
- Zero engines de jogos (`PixiJS`) ou dependências administrativas carregadas na rota inicial.

## Resultados Medidos (5 frias + 5 quentes, 390×844 DPR2, CPU 4×, Fast 3G)
- **Antes (INTEGRATION-01):** `3244 ms` (frio) · `806 KB` · `CLS 0.001`
- **Depois (Frio):** Mediana **`1416 ms`** (`1400–1436 ms`), `CLS 0.001`, `TBT 66 ms`, `TTFB 151 ms`, `INP 65 ms`
- **Depois (Quente):** Mediana **`660 ms`**, `49 KB`
- **Lighthouse Mobile:** Performance **99** · Accessibility **100** · Best Practices **96**
