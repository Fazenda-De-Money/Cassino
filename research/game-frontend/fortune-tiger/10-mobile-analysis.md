# 10 — Análise Responsiva Mobile & Desktop (5 Viewports Obrigatórios)

Medições exatas em `corezero-slots-metrics.json` vs arquitetura `9:16` observada no Fortune Tiger.

## 1. Medições Empíricas do CORE_ZERO (`:3304/mobile-shell-preview/portfolio/slots`)

| Viewport | Load (ms) | Overflow (px) | Header (`pctH`) | Stage Card (`pctH`) | Canvas Pixi (`px` / `pctH`) | Outcome (`pctH`) | Footer + CTA (`pctH`) | Espaço Vazio Estimado |
|---|---:|---:|---:|---:|---|---:|---:|---:|
| **`360x800`** | 1146 | 0 | 61px (`7.6%`) | 280px (`35.0%`) | `314x162` (`20.3%`) | 46px (`5.8%`) | 85px (`10.6%`) | ~328px (`41.0%`) |
| **`390x844`** | 913 | 0 | 61px (`7.2%`) | 280px (`33.2%`) | `344x178` (`21.1%`) | 46px (`5.5%`) | 85px (`10.1%`) | ~372px (`44.1%`) |
| **`430x932`** | 921 | 0 | 61px (`6.5%`) | 280px (`30.0%`) | `360x186` (`20.0%`) | 46px (`4.9%`) | 85px (`9.1%`) | ~460px (`49.4%`) |
| **`768x1024`** | 925 | 0 | 61px (`6.0%`) | 292px (`28.5%`) | `360x186` (`18.2%`) | 46px (`4.5%`) | 85px (`8.3%`) | ~540px (`52.7%`) |
| **`1440x900`** | 914 | 0 | 61px (`6.8%`) | 292px (`32.4%`) | `360x186` (`20.7%`) | 46px (`5.1%`) | 85px (`9.4%`) | ~416px (`46.2%`) |

## 2. Diagnóstico Mobile-First & Lições da Referência
1. **Subutilização vertical (`20%` vs `67.5%`):** Por limitar o `maxWidth` interno do canvas a `360px` com razão panorâmica `1.94:1` (`360x186`) e centralizar com `justify-center`, o palco de cilindros ocupa apenas ~`18%–21%` da altura em todos os viewports, deixando `41%–52.7%` da tela vazia.
2. **Alvos de toque e zona do polegar (`OBSERVED` positivos no CORE_ZERO):** Todos os botões do header (`44x44px`) e `primaryCta` (`48px` de altura) passam WCAG `>= 44px` e `0` overflow horizontal em todos os 5 viewports. Porém, no Fortune Tiger o botão Spin circular central (`22%` de largura, destacado verticalmente sobre o deck) cria ponto focal imediato com alcance natural de uma mão em `360x800`–`430x932`.
3. **Adaptação Tablet (`768x1024`) & Desktop (`1440x900`):**
   - No Fortune Tiger (`DOCUMENTED`), em telas paisagem/desktop o canvas `9:16` mantém um container vertical centralizado rodeado por backdrop escuro lateral harmonizado, preservando idêntica leitura ocular sem esticar os cilindros horizontalmente.
   - No CORE_ZERO (`corezero-slots-1440x900-idle.png`), o fundo plano escuro `#181a22` sem textura/moldura cenográfica faz o palco de `360px` parecer pequeno isolado no centro de `1440x900`.
4. **Regra para a Especificação Clean-Room:** Construir um palco portrait `max-w-[440px]` com **topo cenográfico + moldura de cilindros expandida** (`~52%–62%` da altura mobile), zero espaço morto interno e fundo radial sutil nas laterais em `>= 768px`.
