# Mobile UX & Responsividade

- **Nobre Floating Dock (Variação B · Floating Glass):** cápsula flutuante em vidro fosco, altura `74px`, `max-width: 440px`, margem `12px`, `env(safe-area-inset-bottom)`, alvos `>= 44×60px`.
- **Touch vs Mouse:** magnificação magnética restrita a `pointerType === "mouse"`; touch recebe compressão `0.94` e retorno suave em 1 único toque.
- **Dynamic Viewport (`dvh`/`svh`):** usado em shells full-height e drawers para adaptação ao teclado virtual e barras móveis.
- **Matriz testada:** 12 viewports (`320×568` até `1920×1080`) com `0px` overflow horizontal.
