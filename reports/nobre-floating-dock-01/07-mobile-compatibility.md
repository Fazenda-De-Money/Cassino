# 07 — Compatibilidade Mobile (9 Viewports Obrigatórios)

Todos os 9 viewports foram testados no Chrome real via Playwright (`test-results.json`):

| Viewport | Touch | Overflow Horizontal | Status |
|---|---|---|---|
| `320x568` | Sim | `0px` | PASS |
| `360x800` | Sim | `0px` | PASS |
| `375x812` | Sim | `0px` | PASS |
| `390x844` | Sim | `0px` | PASS |
| `393x852` | Sim | `0px` | PASS |
| `414x896` | Sim | `0px` | PASS |
| `430x932` | Sim | `0px` | PASS |
| `768x1024` | Sim | `0px` | PASS |
| `1024x768` | Não | `0px` | PASS |

- `safe-area-inset-bottom` aplicado na base do dock.
- Rótulos essenciais sempre visíveis no mobile (não depende de hover/tooltip).
- Navegação em 1 único toque (sem exigir dois toques).
