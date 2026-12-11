# 15 — Viewports e acessibilidade

- Viewports: 320×568, 360×740, 375×667, 390×844, 412×915, 768×1024, 1024×768, 1280×800, 1366×768 e 1920×1080.
- Páginas: `/`, `/catalog`, `/login` (visitante) e `/account`, `/wallet`, `/favorites` (autenticado).
- axe com tags wcag2a, wcag2aa, wcag21a e wcag21aa.

| Medida | Resultado |
|---|---|
| Casos | 60 |
| Overflow horizontal | 0 |
| Violações serious/critical | 0 (após `872b7494`; antes, 30 casos com `label-content-name-mismatch`) |
| Erros de página | 0 |

- Screenshots: `screenshots/vp-<largura>x<altura>-home.png` e `vp-390x844-conta.png` / `vp-1024x768-conta.png`.
