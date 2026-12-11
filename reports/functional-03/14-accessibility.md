# 14 — Auditoria de Acessibilidade e Viewports (60/60)

Executada suíte `axe-core` (tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`) em **10 viewports × 6 páginas = 60 combinações** contra `127.0.0.1:3722` e `127.0.0.1:3723`:
- **Viewports testados:** `320×568`, `360×800`, `390×844`, `414×896`, `430×932`, `768×1024`, `1024×768`, `1366×768`, `1440×900`, `1920×1080`.
- **Rotas testadas:** `/`, `/catalog`, `/login`, `/register`, `/favorites`, `bo:/login`.
- **Resultado:** **`60 / 60 PASS`** — **0** violações `critical`, **0** violações `serious`, **0** casos de overflow horizontal (`scrollWidth > innerWidth`).
- Confirmado também Lighthouse Accessibility **100/100** nas três rotas principais (`/`, `/catalog`, `/login`), áreas de toque >= 44px, respeito a `prefers-reduced-motion` e nomes acessíveis preservados.
