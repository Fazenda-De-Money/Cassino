# 03 — Performance do Catálogo Mobile (`/catalog`)

## Causa-Raiz (`INT-PERF-01`)
1. `CatalogA`, `LabProvider`, `ShellA` e `GameSheet` chamavam `useSearchParams()`, fazendo `<Suspense fallback={<div className="lab-root pa pa-canon" />}>` descartar toda a grade do catálogo no HTML SSR (`LCP 4884 ms`).
2. `GRID_SIZES` usava `31vw` (`241,8 px` físicos em `390×844 DPR2`), forçando download de capas `480.webp` (~85 KB) em vez de `240.webp` (~29 KB).
3. Capas acima da dobra (`i = 3..8`) usavam `loading="lazy"` esperando layout/CSS (`t = 1380 ms`) e concorriam com logo/símbolo de barra (`91,3 KB`).

## Correções Aplicadas
- `apps/player/src/app/catalog/page.tsx`: Server Component `async` lendo `searchParams.cat` e passando `initialCat`.
- `apps/player/src/design-lab/state.tsx`, `ShellA.tsx`, `shared/ui.tsx`, `ScreensA.tsx`, `CanonicalFrame.tsx`: isolamento de `useSearchParams()` em `<Suspense fallback={null}><LabUrlSync /></Suspense>`; remoção do `<Suspense>` bloqueante de `CanonicalFrame`.
- `GRID_SIZES` ajustado para `28vw` (`218 px <= 240w`) e carregamento `priority={i < 3}` + `eager={i < 9}`.
- Variantes Retina 2× compactas `esmeralda-simbolo-nav.webp` (5,9 KB) e `esmeralda-logo-nav.webp` (8,5 KB) no header.

## Resultados Medidos (5 frias + 5 quentes, 390×844 DPR2, CPU 4×, Fast 3G)
- **Antes (INTEGRATION-01):** `4884 ms` (frio) · `651 KB` · `CLS 0.001`
- **Depois (Frio):** Mediana **`1576 ms`** (`1564–1876 ms`), `CLS 0.001`, `TBT 92 ms`, `INP 133 ms`, `TTFB 151 ms`, `751 KB`
- **Depois (Quente):** Mediana **`664 ms`**, `54 KB`
- **Lighthouse Mobile:** Performance **91** · Accessibility **100** · Best Practices **96**
