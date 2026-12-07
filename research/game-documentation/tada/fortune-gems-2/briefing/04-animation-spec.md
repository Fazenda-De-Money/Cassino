# Especificação de Animação — Fortune Gems 2 (TaDa Gaming)

A ficha oficial de 1 página apresenta quadros estáticos sem timeline numérica de frames, FPS ou curvas de easing `[NÃO DOCUMENTADO]`. Esta especificação separa evidências visuais diretas de inferências de engenharia para o player HTML5.

## 1. Estados Visuais e Eventos de Animação

| Estado / Cena | Evidência na Fonte | Comportamento Esperado | Origem |
|---|---|---|---|
| Giro e parada `3x3 + 1` | Thumbnail superior com `5x`, `WHEEL`, `15x` alinhados no 4º cilindro | Cilindros `1–3` param em sequência esquerda→direita; 4º cilindro (`WIN MULTIPLIER`) encerra por último | `[DOCUMENTADO — p. 1]` / `[INFERIDO]` |
| Destaque de linha vencedora | Clarão radial dourado intenso sobre a célula central no thumbnail superior | Flash aditivo (`glow`) centrado na combinação vencedora com irradiação luminosa | `[DOCUMENTADO — p. 1]` / `[INFERIDO]` |
| Gatilho da `Lucky Wheel` | Texto: *"chance to trigger the Lucky Wheel with Scatter symbols"* + thumb 2 com `WHEEL` no 4º cilindro | Destaque do símbolo `WHEEL` no 4º cilindro → transição de entrada da `Lucky Wheel` sobre a grade `3x3` | `[DOCUMENTADO — p. 1]` / `[INFERIDO]` |
| Rotação da `Lucky Wheel` | Roda com valores internos (`5,000K`, `80K`, `20,000`, `50`, `1,500`) e anel externo (`2X`, `5X`, `10X`, `15X`) | Rotação contínua com desaceleração suave; possível giro independente do anel externo de multiplicadores | `[DOCUMENTADO — p. 1]` / `[INFERIDO]` |
| Reação do Garuda dourado | Estátua alada posicionada junto à borda inferior da roda | Reflexo metálico (sheen) e elevação sutil de asas durante a exibição da `Lucky Wheel` | `[INFERIDO]` |

## 2. Parâmetros Técnicos de Movimento

| Parâmetro | Especificação | Origem |
|---|---|---|
| Engine / Runtime alvo | `HTML5` (`Devices: All devices`) | `[DOCUMENTADO — p. 1]` |
| Duração de spin normal / turbo (ms) | Não informada no Game Sheet | `[NÃO DOCUMENTADO]` |
| Curvas de easing / antecipação | Antecipação no 4º cilindro quando `WHEEL` entra em foco; desaceleração cúbica na parada da roda | `[INFERIDO]` |
| Escalonamento Big / Mega / Super Win | Telas intermediárias de celebração não aparecem nos thumbnails | `[NÃO DOCUMENTADO]` |
| Efeitos de partículas | Raios e partículas solares no centro do `3x3` no thumbnail superior | `[DOCUMENTADO — p. 1]` |

## 3. Máquina de Estados de Animação (`CORE_ZERO`)

1. **`IDLE`:** Grade `3x3 + 1` em repouso; brilho ambiente suave no templo ao pôr do sol `[INFERIDO]`.
2. **`SPINNING_REELS`:** Giro simultâneo dos 3 cilindros principais + 4º cilindro `WIN MULTIPLIER`, com parada escalonada (`reel1 -> reel2 -> reel3 -> multiplierReel`) `[INFERIDO]`.
3. **`WIN_HIGHLIGHT`:** Pulso dourado nas células vencedoras da grade `3x3` e destaque do token multiplicador ativo no 4º cilindro `[DOCUMENTADO — p. 1]` / `[INFERIDO]`.
4. **`LUCKY_WHEEL_ACTIVE`:** Entrada da `Lucky Wheel` sobre a porção `3x3` quando `WHEEL` dispara o recurso, mantendo o 4º cilindro visível à direita `[DOCUMENTADO — p. 1]`.

## 4. Diretrizes de Desempenho e Conforto Visual

- **Cadência `3+1`:** Manter o 4º cilindro visualmente distinto durante a rotação, com parada ligeiramente atrasada após o 3º cilindro para sustentar a leitura de expectativa do multiplicador ou `WHEEL` `[INFERIDO]`.
- **Decaimento do flash central:** Limitar o pico de brilho do `glow` central a um pulso breve para não ocultar por tempo excessivo os símbolos premiados na grade `3x3` `[INFERIDO]`.
- **Preferência de movimento reduzido:** Quando `prefers-reduced-motion: reduce` estiver ativo, substituir a rotação prolongada da `Lucky Wheel` e o flash radial por transição de opacidade rápida exibindo diretamente o setor sorteado `[INFERIDO]`.
