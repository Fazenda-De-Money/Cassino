# Especificação de Animação — Fortune Rabbit (`pgsoft/fortune-rabbit`)

> **Regra documental:** Gatilhos, contagens e estados visuais são `[DOCUMENTADO — p. 3, 5, 6, 7, 9]`; durações exatas em milissegundos e curvas de interpolação não constam no PDF `[NÃO DOCUMENTADO]`.

## 1. Ciclo Principal de Giro (Main Game)
1. **Splash → Main Game:** `[DOCUMENTADO — p. 5]` A tela inicial de skate desaparece em fade-out revelando o palco `3-4-3`.
2. **Giro padrão (`Standard Spinning Reels`):** `[DOCUMENTADO — p. 4, p. 9]` Toque em `SPIN` (ou `<Space>` no PC; segurar `<Space>` gira continuamente) inicia os 3 cilindros assimétricos (`3-4-3`); tocar no botão ou na área de jogo interrompe antecipadamente; `TURBO SPIN` encurta a rotação no jogo base.
3. **Avaliação dupla (Linhas + `Prize Symbols`):** `[DOCUMENTADO — p. 5, p. 8]`
   - Símbolos regulares + `Wild` avaliam as 10 bet lines da esquerda para a direita.
   - `Prize Symbols` (`0.5x` a `500x`) são avaliados por **contagem global**: se `>= 5` caírem simultaneamente em qualquer célula do grid (como na `p. 5` direita: `100 + 100 + 100 + 100 + 1,000 + 200` no grid, exibindo `31.06` na faixa), todos os valores são somados e pagos.

## 2. Mecânica de Bônus (`Fortune Rabbit Feature` — 8 Fortune Spins)
- **Gatilho:** `[DOCUMENTADO — p. 3, p. 6]` Acionada aleatoriamente durante qualquer giro enquanto os cilindros estão rodando (`hit rate 0.77%` `[DOCUMENTADO — p. 4]`).
- **Sequência de transição (`p. 3, p. 6`):**
  1. Logo `FORTUNE Rabbit` e fogos surgem sobre o grid com faixa `"5 TO WIN!"` (`p. 3, p. 6` esq.).
  2. Um pergaminho vermelho desdobra sobre o centro anunciando `"8 FORTUNE SPINS"` com fogos acesos e fogos de artifício no céu noturno (`p. 3, p. 6` centro).
  3. **Modo Feature ativo (`p. 3, p. 6` dir., `p. 7`):** Os botões inferiores dão lugar ao contador `"FORTUNE SPIN: 7"` (regressivo de `8` a `0`); no topo do grid aparece o badge `"5 TO WIN!"`.
  4. **Comportamento dos cilindros:** `[DOCUMENTADO — p. 3, p. 6]` Durante as 8 rodadas, **apenas `Prize Symbols`** (e espaços escuros vazios) podem aparecer nas 10 células; não há símbolos comuns nem `Wild`.
  5. **Coleta em cada Fortune Spin:** `[DOCUMENTADO — p. 5, p. 7]` Sempre que 5 ou mais `Prize Symbols` pousam em uma Fortune Spin (ex. `p. 7`: 10 placas `Prize` ocupando todo o grid — `100, 2,000, 100, 100, 100, 1,000, 1,000, 200, 2,000, 10,000`), os valores são somados e acumulados ao prêmio.

## 3. Celebrações e Teto de Prêmio (`p. 4, p. 7`)
- **Faixas de Big Win:** `[DOCUMENTADO — p. 4]` `Big Win` (`x20–x35`, `1/132`), `Mega Win` (`x35–x50`, `1/957`), `Super Mega Win` (`>= x50`, `1/623`).
- **Overlay `SUPER MEGA WIN` (`p. 7`):** Coelho no topo sobre moldura dourada com espirais de nuvens, título em 3D laranja/amarelo, valor total (`21,900.00`) e tigela dourada de coelho transbordando moedas na base.
- **Teto máximo:** `[DOCUMENTADO — p. 4, p. 7]` `5000x` da aposta total (`Max Exposure` e `Max Win`).

## 4. Diretrizes de Implementação para Protótipo CORE_ZERO `[INFERIDO]`
- Diferenciar claramente os dois modos visuais (Base: células azul-índigo com símbolos mistos vs Feature: células escuras exclusivas de placas `Prize` + contador regressivo).
- Em `prefers-reduced-motion`, suprimir fogos de artifício de fundo e animações de contagem acelerada, mantendo transição instantânea de pergaminho e placas `Prize` `[INFERIDO]`.
- Em modo neutro CORE_ZERO (`14D`), animar apenas sequências sintéticas sem apostas reais.
