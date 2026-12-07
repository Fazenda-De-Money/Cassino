# Relatório Técnico — CORE_ZERO Terminal 4 · Missão 14D.2 (Animation Lab & Sistema de Cena)

## 1. Endereço Local & Preservação
- **URL do Animation Lab:** `http://127.0.0.1:3304/mobile-shell-preview/animation-lab-14d2`
- **Touro Obsidiana preservado:** `http://127.0.0.1:3304/mobile-shell-preview/game-lab-13d2/obsidian-bull` (inalterado; regressão `obsidian-bull-13d3.spec.ts` 100% aprovada após o build final).
- **Políticas cumpridas:** `LOCAL_ONLY = TRUE`, `REAL_MONEY_ENABLED = FALSE`, `REMOTE_PUBLICATION_ALLOWED = FALSE`; `SDK 0.2.0`, `EventBookV1`, ledger e RNG preservados sem alterações.

## 2. Character Animation System (7 Estados Independentes)
Módulo `apps/player/src/lib/animation-lab-14d2/character-rig.ts` + renderizador `apps/player/src/components/animation-lab-14d2/AnimationLabPixiStage.tsx`:
- Hierarquia Skeletal 2D (`rigRoot -> torsoGroup -> {leftArm, rightArmGroup -> crystalSprite, headGroup -> {pupilL, pupilR, eyelidL, eyelidR}}`).
- Estados acionáveis individualmente, com pausa, `-1/+1` quadro, scrubber e velocidade (`0.25× / 0.5× / 1×`):
  1. `CHARACTER_IDLE` (`180` quadros em loop)
  2. `CHARACTER_BREATHING` (`150` quadros em loop)
  3. `CHARACTER_BLINK` (`90` quadros em loop — fechamento de pálpebras sobre as órbitas oculares)
  4. `CHARACTER_LOOK` (`150` quadros em loop — rotação cervical e varredura ocular esquerda/direita)
  5. `CHARACTER_GESTURE` (`120` quadros em loop — elevação independente de braço direito e prisma esmeralda)
  6. `CHARACTER_TRANSFORMATION` (`150` quadros — transição vertical por máscara com feixe luminoso revelando pose alternativa e armadura em **Ouro 24k Forjado** + reflexo especular)
  7. `CHARACTER_RETURN` (`120` quadros — reversão controlada de ouro para o rig articulado de obsidiana)

## 3. Transformação Artística & Environment Effect System
- Assets autorais dedicados (`apps/player/public/art/animation-lab-14d2/`, zero filtros CSS como substituto de material): `bull-torso-obsidian`, `bull-head-obsidian`, `bull-arm-left`, `bull-arm-right`, `bull-crystal-relic`, `bull-transformed-gold`, `env-sanctuary-gold`, `env-sky-clouds`, `env-banner-jade`.
- Efeitos ambientais independentes (`environment-effects.ts`): partículas decorativas, luz volumétrica rotativa, reflexos metálicos especulares, nuvens parallax, **deformação de tecidos via `PIXI.MeshPlane` (malha 6×12 vértices)**, gradientes animados, sombras dinâmicas, parallax de profundidade e 3 modos de iluminação (`Santuário Esmeralda`, `Forja Dourada`, `Crepúsculo Místico`).

## 4. Result Overlay System Neutro & Numeric Animation Lab
- `NumericAnimationLab.tsx`: `AnimatedTabularNumber` com `tabular-nums`, largura estável (`min-w-[12ch]`), presets fictícios (`0,00`, `25,00`, `450,00`, `5.000,00`, `18.750,50`), easings (`linear`, `easeOutCubic`, `easeOutExpo`) e modo estático acessível.
- `NeutralResultOverlay.tsx`: moldura esculpida SVG própria, foco preso (`useModalAccessibility`), `Escape`, suporte a `reducedMotion` e duração/apresentação estritamente constantes independentemente do valor exibido (zero `Big Win / Mega Win / Super Mega Win`).

## 5. Avaliação de Ferramentas & Licenças (Seção 8)
- **Em uso direto no bundle (MIT):** `pixi.js@8.23.0` (WebGL + `PIXI.MeshPlane` nativo), `@playwright/test` + `axe-core` (validação visual e WCAG AA), `FFmpeg` (`libvpx-vp9` / `ffprobe` local para gravação A–H), `Pillow` (recorte alpha e comparação objetiva de pixels).
- **Avaliação técnica sem adição desnecessária de dependências:**
  - *Spine Runtimes / DragonBonesJS:* exigem licenciamento comercial para pipelines Spine em produção ou arquivos skeleton exportados; para nosso rig modular de 5–8 peças + transformação de material por máscara, a hierarquia nativa `PIXI.Container` + `PIXI.MeshPlane` atende com menor bundle e controle determinístico por quadro em CSP estrita.
  - *Three.js / Blender / Cocos / FreeTexPacker / REA / Spector.js / pixelmatch:* mantidos apenas como referências de pipeline e inspeção; nenhuma textura/rig proprietário de terceiros foi extraído sem licença.

## 6. Vídeos Obrigatórios A–H (`research/animation-lab-14d2/recordings/`)
Todos em VP9 `yuv420p` (`460×288`, `14 fps`, verificados via `ffprobe`):
- `A-character-idle.webm` (`38` quadros, `2.714s`)
- `B-body-movement.webm` (`79` quadros, `5.642s`)
- `C-material-transformation.webm` (`56` quadros, `4.000s`)
- `D-lighting-transition.webm` (`47` quadros, `3.357s`)
- `E-environment-effects.webm` (`60` quadros, `4.285s`)
- `F-result-overlay.webm` (`17` quadros, `1.214s`)
- `G-numeric-animation.webm` (`43` quadros, `3.071s`)
- `H-return-to-initial.webm` (`43` quadros, `3.071s`)

Tira consolidada de keyframes: `research/animation-lab-14d2/keyframes/keyframes-master-A-to-H.png`.
Métricas objetivas de variação de pixels entre quadros: `research/animation-lab-14d2/motion-diff-audit.json` (`31,95%` a `81,31%`).

## 7. Testes, Segurança & Performance
- **Unitários (`vitest`):** `28` arquivos / `96` testes aprovados (`tests/unit/animation-lab-14d2.test.tsx` incluído).
- **Typecheck & Lint:** `tsc --noEmit` e `eslint` com `0` erros e `0` warnings.
- **Playwright E2E (`14D.2` + regressão `13D.3`):** aprovados; `0px` overflow em `390×844` e `1440×900`; `0` violações `axe-core` WCAG AA; `0` violações CSP; `0` erros HTTP/console (excluindo `/favicon.ico` filtrado); `23.7 FPS` médios em SwiftShader WebGL headless.
- **Semgrep (`uvx --offline semgrep`):** `210` regras em `7` arquivos -> `0 findings`.
