# Relatório de Redesign Visual — CORE_ZERO Terminal 4 · Missão 13D.3 (Touro Obsidiana)

## 1. Endereço Local & Escopo
- **URL ativa (`:3304`):** `http://127.0.0.1:3304/mobile-shell-preview/game-lab-13d2/obsidian-bull`
- **Escopo estrito:** Apenas `obsidian-bull` foi reconstruído; os demais 39 títulos permaneceram bloqueados até aprovação visual desta interface.
- **Contratos & Serviços:** `CATALOG_V1`, `PRESENTATION_V1`, `@core-zero/consumer-lab@0.2.0`, RNG, ledger, `apps/player/next.config.ts` e a porta `:3002` permaneceram intactos.

## 2. Comparação Visual Lado a Lado (A | B | C)
- **A — Referência Oficial (Fortune Ox · PG Soft):** Recortes em `research/game-lab-13d3/reference-a/` extraídos de `/home/curto-circuito/Downloads/Fortune_OxGameinformation_EN.pdf` (HTTP 200, 9 págs.). Vídeo oficial verificado via oEmbed (`https://www.youtube.com/watch?v=eqAL24FaHV0`, HTTP 200, `PG SOFT OFFICIAL`). SlotCatalog (`https://slotcatalog.com/en/slots/Fortune-Ox`) retornou HTTP 403 (`UNAVAILABLE`, sem contorno).
- **B — Versão Rejeitada (13D.2):** Arquivada em `research/game-lab-13d3/baseline-rejected-b/` nas 4 resoluções (`360x800`, `390x844`, `430x932`, `1440x900`). Apresentava fundo vazio, ícone `64px` estático, emojis (`🍒`, `🍋`), cards de formulário e strings técnicas expostas.
- **C — Nova Versão Desenvolvida (13D.3):** Full-bleed vertical `19.5:9` no celular e centralizada proporcionalmente no desktop `1440x900`, moldura arquitetônica `3-4-3` com 10 medalhões numerados, Guardião Touro Obsidiana integrado à câmara inferior, faixa limpa no mundo (`"Touro Obsidiana · Demo Fictícia"`) e plinto compacto com botão central circular esculpido.

Pranchas comparativas geradas:
- `research/game-lab-13d3/comparisons/compare-abc-360x800.png`
- `research/game-lab-13d3/comparisons/compare-abc-390x844.png`
- `research/game-lab-13d3/comparisons/compare-abc-430x932.png`
- `research/game-lab-13d3/comparisons/compare-abc-1440x900.png`
- `research/game-lab-13d3/comparisons/compare-abc-motion-390x844.png`
- `research/game-lab-13d3/comparisons/compare-abc-result-390x844.png`
- `research/game-lab-13d3/comparisons/compare-6-states-new-c.png`

## 3. Screenshots (4 Resoluções × 6 Estados) & Vídeo
- **Screenshots (`research/game-lab-13d3/screenshots/`):** Cobre `360x800`, `390x844`, `430x932` e `1440x900` em `1-initial`, `2-idle-a/b`, `3-motion-character`, `4-reels-spinning`, `5-result` e `6-info-modal`.
- **Vídeo contínuo WebM:** `research/game-lab-13d3/recordings/obsidian-bull-13d3-390x844.webm` (VP9 `yuv420p`, `390x844`, `5.642s`, `79` quadros gravados via CDP screencast; auditoria em `ffprobe-obsidian-bull-13d3.json`).
- **Storyboard:** `research/game-lab-13d3/storyboards/obsidian-bull-13d3-storyboard.png`.

## 4. Recursos Gráficos Produzidos (100% Autorais)
- Cenário vertical 9:16: `apps/player/public/art/obsidian-bull-13d3/sanctuary-backdrop.{webp,jpg}` (`720x1280`).
- Guardião Touro Obsidiana animado (fundo recortado em alpha limpo, `512x512`): `guardian-bull-idle.{webp,png}` e `guardian-bull-surge.{webp,png}`.
- 7 Símbolos ilustrados individuais (`256x256` em `apps/player/public/art/obsidian-bull-13d3/symbols/`): `guardian-wild`, `emerald-crown`, `vault-chest`, `jade-chalice`, `bronze-seal`, `amber-lantern`, `crystal-shards`. Zero emojis ou cards administrativos na interface.

## 5. Animações & Delta Objetivo de Movimento
- **Repouso contínuo (ticker 60fps):** respiração senoidal (`scaleX/Y`), flutuação vertical (`bobbing`), leve balanço (`rotation`), pulsar da joia superior, halo esmeralda e 24 partículas ascendentes (`51.96%` de pixels alterados na região do Guardião em `950ms` — `motion-diff-audit.json`).
- **Apresentação em movimento:** transição suave para pose `guardian-bull-surge`, elevação, rotação acelerada de raios aditivos e intensificação de partículas (`75.26%` de pixels alterados na transição).
- **Cilindros `3-4-3`:** tiras mascaradas individuais em WebGL (`ObsidianBullPixiCanvas.tsx`), alongamento vertical dinâmico em alta velocidade (`35.92%` de pixels alterados na área dos rolos), parada escalonada por rolo com overshoot amortecido (`easeOutBackClamp`) e traçado luminoso das linhas vencedoras.
- **Modo Acessível:** respeito a `reducedMotion` e alternativa `ObsidianBullSvgStage.tsx` mantendo os mesmos assets ilustrados.

## 6. Limitações de Licenciamento
- **LICENSE_BLOCKED:** Todos os assets, mascote, marca, áudios e texturas originais de **Fortune Ox (PG Soft)** são proprietários e não possuem licença para redistribuição.
- A Versão C não é uma cópia de assets da PG Soft; reproduz a arquitetura composicional `3-4-3` vertical em **identidade visual original** (Obsidiana, Bronze Forjado e Esmeralda Imperial) com créditos fictícios (`FCRED`), sem dinheiro real, sem apostas e sem autoplay.

## 7. Testes & Segurança
- **Unitários (`vitest`):** `27` arquivos / `94` testes aprovados (`tests/unit/obsidian-bull-13d3.test.tsx` + suíte completa).
- **Typecheck & Lint:** `tsc --noEmit` e `eslint` com `0` erros/warnings.
- **E2E Playwright (`13D.3` + regressão `13D.2` e `13D.1`):** 100% aprovados; `0` overflow X/Y nas 4 resoluções, `0` violações `axe-core` WCAG 2A/2AA, `0` violações CSP, `0` erros HTTP/console (exceto `/favicon.ico` filtrado no tracker).
- **Semgrep (`uvx --offline semgrep`):** `210` regras em `6` arquivos `obsidian-bull-13d3` -> `0 findings`.

## 8. Performance (Headless SwiftShader WebGL)
Dados coletados em `research/game-lab-13d3/metrics-obsidian-bull-13d3.json` (renderização software SwiftShader):
- `360x800`: `webglActive: true`, `fpsAvg: 22.9`, `frameTimeP95Ms: 66.7`
- `390x844`: `webglActive: true`, `fpsAvg: 20.0–22.8`, `frameTimeP95Ms: 83.4–100.0`, `79` frames em vídeo
- `430x932`: `webglActive: true`, `fpsAvg: 22.1`, `frameTimeP95Ms: 50.1`
- `1440x900`: `webglActive: true`, `fpsAvg: 20.5`, `frameTimeP95Ms: 83.2`
