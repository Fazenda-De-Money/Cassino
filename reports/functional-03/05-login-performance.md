# 05 — Performance do Login Mobile (`/login`)

## Causa-Raiz
1. `/login`, `/register` e `/recover` exibiam apenas `<div className="min-h-screen bg-[#0b1411]" />` vazio no HTML SSR por causa de `useSearchParams()` sob `<Suspense>`.
2. `EmeraldEntranceScene.tsx` montava dois `<img>` simultâneos (`hidden sm:block` 71,4 KB + `block sm:hidden` 34,5 KB), desperdiçando largura de banda mobile, além de animar `<motion.div>` com `initial={ opacity: 0, y: 14 }`.

## Correções Aplicadas
- `login/page.tsx`, `register/page.tsx` e `recover/page.tsx` renderizam `EmeraldEntranceScene` diretamente no SSR com `useSearchParams()` isolado em `<Suspense fallback={null}><AuthQuerySync /></Suspense>`.
- Unificado backdrop em um único `<picture><source media="(min-width: 640px)" ... /><img ... fetchPriority="high" /></picture>` + `initial={false}` mantendo microinterações e autenticação real/CSRF/NIST intactas.

## Resultados Medidos (5 frias + 5 quentes, 390×844 DPR2, CPU 4×, Fast 3G)
- **Antes (INTEGRATION-01):** `2864 ms` (frio) · `499 KB` · `CLS 0.0005`
- **Depois (Frio):** Mediana **`1012 ms`** (`936–1044 ms`), `CLS 0.0005`, `TBT 85 ms`, `INP 110 ms`, `492 KB`
- **Depois (Quente):** Mediana **`384 ms`**, `16 KB`
- **Lighthouse Mobile:** Performance **100** · Accessibility **100** · Best Practices **100**
