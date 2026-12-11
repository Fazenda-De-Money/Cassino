# 02 — Design System e Tokens (`Esmeralda Bet`)

- **Identidade preservada:** Paleta escura fosca `#0b1411` / `#101e19` / `#152620` com acento `#10c27a`, dourado discreto `#d9b56a` e modo claro AA (`#f5f8f6` / `#0a5b3f`). Nenhuma dependência visual nova adicionada.

## 1. Padronizações Executadas

| Camada | Arquivo | Padronização Aplicada |
|---|---|---|
| Player tokens & layout | [a.css](../../apps/player/src/design-lab/a/a.css) | `16 px` em busca/filtro, `flex-wrap` em `.pa-page-head`, grid 2 colunas em `320 px` no menu mobile, contraste `var(--l-muted)` e alvos `44 px` no rodapé CMS |
| Player base & targets | [lab-base.css](../../apps/player/src/design-lab/shared/lab-base.css) | `.lab-link-btn` com `min-width: 44px; min-height: 44px`; `[data-reduced-motion="true"]` alinhado ao `@media (prefers-reduced-motion: reduce)` |
| Backoffice base CSS | [globals.css](../../apps/backoffice/src/app/globals.css) | `touch-action: manipulation`, `-webkit-tap-highlight-color: transparent`, `scroll-margin-bottom: 96px`, cobertura `[data-reduced-motion="true"]` |
| Backoffice primitives | [primitives.tsx](../../apps/backoffice/src/components/ui/primitives.tsx) | `Input`, `Select` e `Textarea` em `text-base` (`16 px`), `tabular-nums` em `KpiCard`, microfeedback `:active` compositor-only em `Button` |
