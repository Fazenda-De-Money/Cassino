# Missão 10D — Inventário e Pipeline de Assets 2.5D

**Identidade:** Esmeralda Clássica · **Proveniência:** 100% original em `apps/player/public/art/emerald/stage/`.

## 1. Pipeline de Produção
1. Fontes vetoriais SVG authoring local (`sources/*.svg`) com iluminação radial/linear e chanfros metálicos Esmeralda & Ouro.
2. Rasterização lossless intermediária (`originals/*.png`).
3. Empacotamento WebP otimizado (`stage/*.webp`) + manifesto JSON de UV (`slots-atlas-25d.json`).
4. Carregamento via `loadLocalPixiTexture()` (`Image` + `decode()` + `PIXI.Texture.from`) mantendo CSP `img-src 'self'` estrita e evitando destruição de cache compartilhado de `PIXI.Assets` entre remontagens.

## 2. Inventário de Assets 2.5D

| Modelo | Arquivo Final | Tamanho (bytes) | Fonte / Lossless | Uso no Renderizador |
|---|---|---:|---|---|
| `roulette_eu` | `roulette-rim-25d.webp` | 41.950 | `sources/roulette-rim-25d.svg` · `originals/roulette-rim-25d.png` (122.395 B) | Aro chanfrado estático pré-renderizado |
| `roulette_eu` | `roulette-wheel-25d.webp` | 62.714 | `sources/roulette-wheel-25d.svg` · `originals/roulette-wheel-25d.png` (229.358 B) | Roda europeia 37 casas em sprite único |
| `roulette_eu` | `roulette-ball-25d.webp` | 1.410 | `sources/roulette-ball-25d.svg` · `originals/roulette-ball-25d.png` (3.318 B) | Esfera metálica isolada |
| `slots_3x1` | `slots-atlas-25d.webp` + `slots-atlas-25d.json` | 35.552 + 710 | `sources/slots-atlas-25d.svg` · `originals/slots-atlas-25d.png` (119.096 B) | Atlas único `576x512` para 6 símbolos + sombra cilíndrica |

## 3. Higiene CSP & Fallback
- `pixi.js/unsafe-eval` mantido exclusivamente para shaders Pixi v8 sob CSP sem `unsafe-eval` global.
- Todos os palcos WebGL oferecem fallback SVG/DOM acessível e toleram `webglcontextlost` sem erro fatal.
