# Acessibilidade e Localização — Fortune Gems 2 (TaDa Gaming)

## 1. Localização e Internacionalização

| Atributo | Valor Documentado | Impacto de UX | Origem |
|---|---|---|---|
| Idiomas suportados | `21` idiomas | Rótulos de interface, regras e textos (`WIN MULTIPLIER`, `WHEEL`) requerem suporte a expansão textual | `[DOCUMENTADO — p. 1]` / `[INFERIDO]` |
| Moedas suportadas | `50+` moedas | Formatação dinâmica de símbolos, separadores e limites (`Min 0.1 EUR` .. `Max 100 EUR`) | `[DOCUMENTADO — p. 1]` / `[INFERIDO]` |
| Indicador de volatilidade | `MED` + 4 pimentas vermelhas | Dupla codificação (rótulo textual + ícone gráfico) para comunicação rápida de risco | `[DOCUMENTADO — p. 1]` |

## 2. Contraste, Legibilidade e Daltonismo

- **Tokens multiplicadores (`5x`, `10x`, `15x`):** Combinam cor distinta (azul, roxo, vermelho) com tipografia numérica espessa em amarelo/dourado e contorno escuro, reduzindo dependência exclusiva de percepção cromática `[DOCUMENTADO — p. 1]` / `[INFERIDO]`.
- **Símbolos `WHEEL` (verde vs vermelho):** Ambos exibem o texto `WHEEL` em caixa alta dourada na base; contudo, se o núcleo verde e o núcleo vermelho indicarem gatilhos ou faixas diferentes na roda, a distinção no thumbnail depende fortemente de cor + leve mudança de ornamento no aro `[DOCUMENTADO — p. 1]` / `[INFERIDO]`.
- **Setores da `Lucky Wheel`:** Combinam fundos vibrantes (azul, laranja, vermelho, verde) com números em amarelo/branco/preto (`5,000K`, `80K`, `20,000`, `50`, `1,500`). Em telas pequenas, textos amarelos sobre azul claro e pretos sobre verde demandam contorno ou sombra para manter contraste `>= 4.5:1` `[DOCUMENTADO — p. 1]` / `[INFERIDO]`.
- **Clarão radial de vitória:** O brilho intenso sobre a célula central no thumbnail 1 pode prejudicar leitores com fotossensibilidade se pulsar por muito tempo `[DOCUMENTADO — p. 1]` / `[INFERIDO]`.

## 3. Controles, Teclado, Foco e Áudio

- **Alvos táteis (`>= 44x44px`):** Botões in-game não aparecem nos thumbnails do PDF, impossibilitando aferir área de toque oficial `[NÃO DOCUMENTADO]`.
- **Navegação por teclado e `ARIA`:** Atalhos (ex.: `Space`/`Enter` para Spin), ordem de tabulação e anúncios para leitores de tela não são mencionados `[NÃO DOCUMENTADO]`.
- **Áudio e legendas visuais:** Ausência de documentação sobre controles de volume, mute independente (BGM/SFX) ou pistas visuais equivalentes `[NÃO DOCUMENTADO]`.

## 4. Requisitos Mínimos de Acessibilidade (`CORE_ZERO`)

| Requisito | Implementação Recomendada | Origem |
|---|---|---|
| Leitores de tela | Região `aria-live="polite"` anunciando multiplicador do 4º cilindro e resultado da `Lucky Wheel` | `[INFERIDO]` |
| Foco de teclado | Anel de foco (`>= 2px` alto contraste) em todos os botões futuros do HUD (`Spin`, `Bet`, `Settings`) | `[INFERIDO]` |
| Redução de movimento | Suporte a `prefers-reduced-motion` suprimindo flashes contínuos e rotação longa da roda | `[INFERIDO]` |
| Independência de cor | Diferenciar variantes `WHEEL` por padrão geométrico distinto além do verde/vermelho | `[DOCUMENTADO — p. 1]` / `[INFERIDO]` |
