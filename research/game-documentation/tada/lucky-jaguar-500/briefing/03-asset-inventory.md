# Inventário de Assets — Lucky Jaguar 500 (TaDa Gaming)

Levantamento completo com base em `page-1.png` (`1945 x 3155 px`). Dimensões individuais em pixels de sprites isolados e especificações de áudio não são fornecidos no PDF `[NÃO DOCUMENTADO]`.

## 1. Símbolos, Wilds e Overlays de Bônus

| Asset / ID Visual | Tipo | Descrição Visual Observada | Origem |
|---|---|---|---|
| `sym-super-wild-500` | Super Wild | Jaguar negro com cocar dourado/vermelho, olhos luminosos e badge `x500` dourado; concede multiplicador até `500x` | `[DOCUMENTADO — p. 1]` |
| `sym-jaguar-mask` | Símbolo alto (Jaguar) | Jaguar dourado com cocar vermelho/verde/azul e colar turquesa; também exibido no portal `LOCK & RESPIN!` | `[DOCUMENTADO — p. 1]` |
| `sym-tablet-500` | Símbolo especial / prêmio | Placa quadrada verde-esmeralda com borda dourada e numeral `500` (linha inferior esquerda) | `[DOCUMENTADO — p. 1]` |
| `sym-regular-pool` | Demais símbolos do paytable | Símbolos inferiores da linha 3 parcialmente encobertos ou não identificados na ficha | `[NÃO DOCUMENTADO]` |
| `overlay-bonus-lock-respin` | Overlay de bônus | Banner `BONUS GAME`, placa vermelha `LOCK & RESPIN!` e card central em pedestal dourado-roxo | `[DOCUMENTADO — p. 1]` |
| `vfx-symbol-payout-labels` | Rótulos numéricos in-reel | Textos `400000`, `x500`, `150000` sobrepostos aos símbolos premiados | `[DOCUMENTADO — p. 1]` |

## 2. Personagem, Cenário e Interface Completa (HUD)

| Asset | Função | Descrição Visual Observada | Origem |
|---|---|---|---|
| `char-jaguar-god` | Personagem interativo | Deus Jaguar à direita da grade, com baú de gemas roxas aos pés | `[DOCUMENTADO — p. 1]` |
| `prop-purple-orb` | Orbe de energia | Esfera roxo-magenta segurada na mão direita no jogo base | `[DOCUMENTADO — p. 1]` |
| `vfx-golden-palm` | Brilho de ativação | Explosão de partículas douradas na palma direita durante `Bonus Game` | `[DOCUMENTADO — p. 1]` |
| `frame-aztec-3x3` | Moldura + barra de blocos | Pedra escura com 4 blocos superiores (um exibindo `x500`) + logo `LUCKY JAGUAR 500` | `[DOCUMENTADO — p. 1]` |
| `btn-back-top-left` | Navegação | Botão circular translúcido com seta `<` no canto superior esquerdo | `[DOCUMENTADO — p. 1]` |
| `btn-ex-bet` | Extra Bet / Ajuda | Ícone `EX` em estilo ígneo com badge `?` no canto inferior esquerdo do palco | `[DOCUMENTADO — p. 1]` |
| `hud-bottom-controls` | Barra inferior principal | Engrenagem, badge `LV 2` + `Balance` (`15,005.00`), `Bet -/+` (`100`), `WIN` (`0.00`), `Turbo` (`Press turbo spin`), `Autoplay`, `Spin` (`TaDa`), Wi-Fi | `[DOCUMENTADO — p. 1]` |
| `hud-audit-footer` | Rodapé técnico | Versão `v_1790_55` à esquerda e `Transaction 19637-552520-05030664` à direita | `[DOCUMENTADO — p. 1]` |
| `ui-modals-rules-history` | Modais internos | Telas de Paytable, Regras, Histórico e Configurações | `[NÃO DOCUMENTADO]` |
| `audio-sfx-pack` | Trilha sonora e efeitos | Não documentado na ficha técnica | `[NÃO DOCUMENTADO]` |

## 3. Notas de Produção e Fidelidade (`CORE_ZERO`)

- **HUD integralmente documentado:** Ao contrário do `Fortune Gems 2`, o `Lucky Jaguar 500` exibe a barra de controle completa nos screenshots, permitindo mapear ordem exata de ícones e telemetria `[DOCUMENTADO — p. 1]`.
- **Campos sem definição matemática:** O significado funcional de `EX ?` (provável Extra Bet `[INFERIDO]`) e do badge `LV 2` ao lado de `Balance` não está explicado no texto oficial `[NÃO DOCUMENTADO]`.
- **Política de criação:** Assets de implementação devem ser desenhados originalmente em vetor/Canvas, mantendo apenas estrutura, paleta e posicionamento de referência `[INFERIDO]`.
