# Layout Responsivo & Matriz de Resoluções — Lebre de Jade

- **Referência oficial (`DOCUMENTED`):** `1080×2340` (`19.5:9` retrato).
- **Estratégia:** Mobile ocupa `100dvh` full-bleed com `aspect-ratio` preservado internamente no palco (`SCENE_W = 432, SCENE_H = 936`) sem `overflow-x` e controles ≥ `44×44px` dentro das safe areas; desktop/tablet centraliza o palco `9:19.5` sobre fundo desfocado coerente com `hare-neon-pagoda.webp`.

| Resolução | Perfil | Enquadramento | Alvo Overflow |
|---|---|---|---|
| `320×568` | Mobile compacto | Full-viewport flexível | `0px` |
| `360×800` | Mobile Android | Full-bleed `19.5:9` | `0px` |
| `390×844` | Mobile iOS referência | Full-bleed `19.5:9` | `0px` |
| `414×896` | Mobile padrão | Full-bleed `19.5:9` | `0px` |
| `430×932` | Mobile grande | Full-bleed `19.5:9` | `0px` |
| `768×1024` | Tablet | Palco `9:19.5` centralizado | `0px` |
| `1080×2340` | Nativo `19.5:9` | Escala `1:1` da referência | `0px` |
| `1440×900` | Desktop HD | Palco centralizado + halo noturno | `0px` |
| `1920×1080` | Desktop FHD | Palco centralizado + halo noturno | `0px` |
