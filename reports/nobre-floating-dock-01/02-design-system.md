# 02 — Design System (Grafite & Bronze NobreBet)

- **Paleta oficial preservada:**
  - `GRAPHITE_DEEP`: `#121212` · `GRAPHITE_SURFACE`: `#1C1E21` · `GRAPHITE_CARD`: `#25282C` · `GRAPHITE_BORDER`: `#34383E`
  - `BRONZE_PRIMARY`: `#B88245` · `BRONZE_LIGHT`: `#E4B779` · `BRONZE_DARK`: `#7A4A1E`
  - `METALLIC_SILVER`: `#B8B8B8` · `IVORY`: `#F2EDE7`
- **Floating Glass:** `rgba(28, 30, 33, 0.92)` + `backdrop-filter: blur(12px)` com `@supports` e fallback sólido `#1C1E21` (escuro) / `#FFFFFF` (claro).
- **Tema Claro:** bronze escurecido para `#7A4A1E` / `#8C5A24` garantindo WCAG AA (`0` violações no `axe-core`).
- **Dimensões:** altura `70px`, `max-width: 440px`, `border-radius: 999px`, `min-touch-target >= 44×54px`, `env(safe-area-inset-bottom)`.
