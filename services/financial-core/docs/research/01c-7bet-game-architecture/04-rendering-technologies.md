# Tecnologias de Renderização — Lobby Público vs Client de Jogo

> **Escopo e Postura Epistêmica:** Distingue o que foi **diretamente observado** no navegador sobre o lobby público e a rota `/demo` da `7bet.lt` (DOM, scripts Webpack, `<canvas>`, `<iframe>`, CDNs) do que é **documentado publicamente** sobre renderizadores in-game de provedores (`HTML5/WebGL/WebGPU`, `PixiJS`, `Phaser`, streaming Live Casino) e compara com o stack real do `CORE_ZERO` T3.

---

## 1. Stack Observado no Lobby Público da `7bet.lt` (Fatos Observados)

A inspeção via Playwright (`1358/output.txt`) em `https://7bet.lt/en/casino` e `/en/games/play-n-go-book-of-dead/demo` mostrou:

| Camada / Indicador | Observação Verificada | Implicação Arquitetural |
|---|---|---|
| **Framework UI** | React (`reactRoot: true`, `data-react-helmet="true"`, `nextData: false`) | SPA cliente pura (não Next.js SSR) |
| **Empacotamento** | Webpack (`webpackChunk_perlas_7bet`, `runtime.3b2e28bd.js`, `main.6b1ed70d.js`) | *Code splitting* por módulo (`AppFooter`, `Modals`, `Notifications`, `swiper.e461a4f9.chunk.js`) |
| **Engines 2D/Game no Lobby** | `window.PIXI === undefined`, `window.Phaser === undefined`, **`canvases === 0`** | Lobby **não** carrega engine gráfica de jogos; usa apenas DOM/HTML/CSS |
| **Mídia e Assets Estáticos** | `1540257937.rsc.cdn77.org`, `1855256537.rsc.cdn77.org`, `/cms/img/...` (`.webp`, `.jpg`, `.svg`) | Thumbnails agrupadas por `provider-id-<id>` + sliders `<video>` (`/cms/content/video-sliders/casino-slider.html`) |
| **WebSockets Anônimos** | Apenas `wss://widget-mediator.zopim.com/...` | Nenhum socket gráfico/de rodada ativo na camada de catálogo |
| **Rota `/demo` anônima** | `canvases === 0`, zero `<iframe>` de provedor, apenas iframes Cookiebot/DoubleClick | Carregamento do client gráfico do provedor é totalmente isolado e condicionado ao gate autenticado |

---

## 2. Tecnologias de Renderização In-Game (Literatura Pública & Open Source)

Quando uma sessão autorizada inicia um jogo, a renderização sai do DOM do lobby do operador e passa ao **Game Client do provedor** (tipicamente montado em `<iframe>` isolado por origem — padrão compatível com loader público `nolimit.js` e demais hubs B2B):

### 2.1 Jogos RNG (Slots, Crash, Mesa Virtual, Instant)
- **PixiJS v8 (`pixijs/pixijs`, SHA `5e6694b9b23b`):** biblioteca 2D focada em velocidade e baixo footprint com renderizadores **WebGL e WebGPU** unificados (`README.md`: `Application`, `Assets`, `Sprite`, filtros, máscaras, *blend modes*, suporte multi-touch). É a base predominante em estúdios de slots que constroem UI própria em HTML/React/Canvas ou engine customizado.
- **Phaser (`phaserjs/phaser`, SHA `4fe048f027f7`):** framework completo HTML5 (WebGL + Canvas, gerenciador de cenas, tweens, áudio e física) adequado para prototipação rápida e jogos casuais/instantâneos estruturados em cenas.
- **Recursos complementares padrão da indústria (literatura pública dos estúdios):** animações esqueléticas (*Spine* / *DragonBones*), *texture atlases* compactados, *audio sprites* via Web Audio API e fallback adaptativo de FPS/resolução para dispositivos móveis (`desktop: true, mobile: true` presente em `5.121/5.123` títulos na 7bet).

### 2.2 Jogos Live Casino (Evolution, Pragmatic Live, Ezugi, BetGames)
- **Camada de Vídeo de Baixa Latência:** entrega por **WebRTC** (sub-segundo para interação em tempo real) ou **LL-HLS / MPEG-DASH** adaptativo via CDN multi-região conforme largura de banda.
- **Camada de Overlay Interativo:** interface HTML/Canvas sobreposta ao vídeo exibindo ficha de apostas, temporizador de janela de aposta, histórico (*roadmap* de baccarat / estatísticas de roleta) sincronizada por WebSocket autoritativo com eventos de câmera/mesa (OCR/RFID no estúdio físico — inferência de documentação comercial pública dos provedores, não inspecionada na 7bet).

---

## 3. Desacoplamento entre Matemática e Apresentação

| Papel | Responsabilidade do Servidor (RGS / Math) | Responsabilidade do Renderer (Client) |
|---|---|---|
| **Sorteio e Payout** | Calcula exclusivamente no servidor (`Blind Math`, RNG criptográfico, `int64` minor units) | **Nenhuma.** Cliente nunca sorteia nem calcula saldo |
| **Contrato Visual** | Emite sequência declarativa de eventos (`ops` em `open-rgs`; *event book* `reveal`/`win`/`fs_trigger` em `math-sdk`) | Traduz eventos em animação (giro dos rolos, destaque de linha, áudio, partículas) |
| **Preferências / Acessibilidade** | Independe de velocidade visual (pode aplicar idempotência se jogador clicar rápido) | Controla `turbo`, *reduced motion*, FPS alvo, fallback SVG/DOM se WebGL falhar |
| **Segurança** | Filtra estado secreto antes do envio (`STRIP_SECRETS` / `filterMatchData`) | Recebe apenas símbolos visíveis, estado permitido e provas públicas pós-rodada |

---

## 4. Comparativo Direto com o `CORE_ZERO` Experimental (T3 Player App)

Inspeção de `core-zero-t03-backoffice/apps/player/package.json` e `src/components/renderer/`:

- **Stack já implementado no T3:** `Next.js ^16.2.9`, `React ^19.2.3`, **`pixi.js ^8.23.0`**, `zustand ^5.0.5`, `@tanstack/react-query ^5.76.0`, `zod ^3.24.4`.
- **Alinhamento positivo observado em `PixiSlotsCanvas.tsx`:**
  - Importação dinâmica de `pixi.js` no cliente (`await import("pixi.js")`).
  - Ciclo de teardown explícito (`createPixiTeardownController`), tratamento de perda de contexto WebGL (`attachContextLossHandlers`) e fallback gracioso para SVG (`onFallbackToSvg`).
  - Respeito a `maxFps` (`30 | 60`) e `reducedMotion`, além de separação entre `PresentationStage.tsx` e renderizadores específicos (`PixiSlotsCanvas.tsx`, `PixiRouletteCanvas.tsx`, `CoinFlipRenderer.tsx`, `DiceRenderer.tsx`).
- **Lacuna de contrato identificada:** enquanto a `7bet.lt` isola provedores heterogêneos via catálogo + launch externo, o T3 renderiza diretamente contra o T2 (`:8081`) usando componentes React+PixiJS internos, mas ainda **carece de um schema padronizado de `EventBook` (ao estilo `math-sdk`)** para que qualquer novo jogo educacional possa dirigir animações no `PresentationStage` sem acoplamento manual por componente.
