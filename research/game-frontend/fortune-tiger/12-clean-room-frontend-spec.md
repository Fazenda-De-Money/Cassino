# 12 — Especificação Frontend Clean-Room (`Esmeralda Clássica`)

Especificação independente para evolução visual do palco de Cilindros no CORE_ZERO mantendo `SDK 0.2.0`, `EventBook V1`, `LOCAL_ONLY = TRUE` e `REAL_MONEY_ENABLED = FALSE`.

## 1. Hierarquia Visual e Composição Mobile-First (`390x844`)
- **Zero aparência de dashboard:** Sem badges `SDK`, sem caixas de telemetria numérica financeira, sem botões de `Autoplay`, `Turbo` ou apostas.
- **Alocação de Viewport (100dvh sem scroll):**
  1. **Header mínimo (`52px`, `6%`):** `← Galeria`, título curto (`Cilindros 3×1`), Som, Tema, `ℹ` Regras.
  2. **Topo Cenográfico & Mascote Autoral (`~18%`):** Arco estilizado Esmeralda em veludo/latão com **Guardião Lince/Autômato Geométrico Esmeralda** em `Texture Atlas` modular, exibindo selo neutro do cenário ativo (ex.: `Cenário 1/2` — nunca `2500x`).
  3. **Moldura & Palco dos Cilindros (`~46%`, `max-w-[440px]`):**
     - Preserva estritamente os **3 rolos independentes** do contrato V1 (`slots_3x1`), ampliando o viewport vertical do canvas (`344x300px` em mobile) com leitura clara da linha central e prévia escurecida das paradas superior/inferior (`cylinderShade`).
     - Fundo interno dos tambores em tom marfim/champanhe suave `#e8e3d5` (dark-framed) ou obsidiana acetinado com alto contraste para gemas esmeralda `#16b364`, lingote/coroa dourada `#e5b54d`, rubi `#dc2626`, sino ouro e trevo jade.
  4. **Faixa Única de Resultado (`56px`, `~7%`):** Substitui o par redundante (`caption + outcome-bar`) mantendo altura fixa (`CLS = 0`).
  5. **Deck Inferior Ergonômico (`~16%`, `cz-pb-safe`):** Botão circular/pílula central proeminente (`min-h-[56px] min-w-[56px]` em esmeralda `#16b364` + aro `#e5b54d`) flanqueado por seletor discreto de cenário (`Cenário 1/2`) e link opcional `ℹ`.

## 2. Arquitetura de Renderização & Acessibilidade
- **Camadas PixiJS v8 (`Render-on-Demand`):**
  - `L0_bg` -> `L1_mascotContainer` (respiração/piscada discreta só quando `playing` ou intervalo leve com `autoStart: false`) -> `L2_reelWindowMask` + `L3_reelContainers[0..2]` (4 sprites/rolo reciclados + `easeOutBack` sutil na parada) -> `L4_goldBezelFrame` (sobreposto às bordas para esconder clipping) -> `L5_outcomeDimmingAndHighlight`.
- **Acessibilidade e Fallbacks (`invioláveis`):**
  - `prefers-reduced-motion`: interrompe rolagem contínua e respiração do mascote; transição direta `150ms` para parada final.
  - `Modo Acessível (SVG/Texto)`: disponível a 1 toque no modal `ℹ`, sem exigir WebGL, com contraste WCAG AA (`>= 4.5:1`) em dark e light mode e anúncios `aria-live="polite"`.
  - **CSP estrita:** mantendo `pixi.js/unsafe-eval` e `loadLocalPixiTexture()` (`Image.decode()`, zero `blob:`/`data:` dinâmico).
