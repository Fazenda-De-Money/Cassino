# 03 — Mapa de Camadas Visuais (`L0`–`L8`) e Composição de Cena

Diagrama comparativo autoral gerado em [layer-map-wireframe.png](file:///home/curto-circuito/Documentos/DEV/core-zero-t04-player-mobile/research/game-frontend/fortune-tiger/screenshots/layer-map-wireframe.png).

## 1. Hierarquia de Profundidade (Z-Order Observado + Inferido)

```mermaid
flowchart TD
  L0["L0: Céu & Templo Fundo (0-100%, esmaecido)"] --> L1["L1: Folhagem & Pétalas Ambientais"]
  L1 --> L2["L2: Mascote no Topo (y: 0-21.5%, atrás do aro dourado)"]
  L2 --> L3["L3: Fundo Pergaminho dos Cilindros (y: 22-67.5%)"]
  L3 --> L4["L4: 3 Cilindros + Símbolos (clipados por Mask na grade)"]
  L4 --> L5["L5: Moldura Ouro, Pilares 4-2-1-3-5 & Patinhas sobrepostas"]
  L5 --> L6["L6: Glow de Vitória, Dimming de Inativos & Faixa Banner/Win"]
  L6 --> L7["L7: Deck Inferior (Telemetria 7.5% + Controles & Spin 17.0%)"]
  L7 --> L8["L8: Modais Secundários (Regras, Som, Configurações)"]
```

## 2. Truques de Profundidade e Sobreposição (`OBSERVED`)
1. **Quebra de plano entre `L2` e `L5`:** O corpo do tigre fica parcialmente escondido *atrás* do beiral dourado superior do `GAME_FRAME` (`y ~19.5%`), enquanto a placa/bilhete (`?` ou `x10`) se projeta à frente dos pilares e as duas patas/unhas douradas decorativas ficam *à frente* da borda inferior dos cilindros (`result_win`, `y ~67%`). Isso cria profundidade de 2.5D sem nenhum motor 3D.
2. **Recorte estrito dos cilindros (`L4` dentro de `L3/L5`):** Os símbolos deslizam por trás das barras verticais douradas em `35.7%` e `64.3%` e atrás dos rodapés superior/inferior da moldura (`22%` e `67.5%`), garantindo zero vazamento para fora do viewport dos rolos.
3. **Alocação de Viewport (Fortune Tiger `9:16` vs CORE_ZERO `390x844`):**
   - **Fortune Tiger (`OBSERVED` em `1080x1920`):** Cenário superior + mascote (`19.5%`) + moldura/grade 3×3 (`48.0%`) + banner resultado inline (`8.0%`) = **`75.5%` de palco visual contínuo**; `0%` de áreas vazias mortas; barra inferior (`24.5%`).
   - **CORE_ZERO atual (`OBSERVED` em `390x844`):** `<canvas>` ocupa **`21.1%`** (`178px`) e o card do palco **`33.2%`** (`280px`), deixando **`~42.6%`** (`~360px`) de área vazia escura entre header/palco e outcome-bar/footer.
4. **Lição principal para o CORE_ZERO:** Aproximar o palco para uma proporção vertical integrada (ou 3×1 expandido com cabeçalho cenográfico e moldura em `45%–58%` da altura útil em `390x844`), unificar a legenda repetida em um único banner integrado à base da moldura e eliminar o vazio vertical improdutivo sem virar dashboard.
