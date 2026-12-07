# Acessibilidade e Ergonomia — Fortune Rabbit (`pgsoft/fortune-rabbit`)

> **Escopo:** Levantamento baseado nos controles oficiais (`p. 9`) e capturas visuais (`p. 5–8`), definindo cuidados de acessibilidade para protótipos CORE_ZERO (`LOCAL_ONLY = TRUE`).

## 1. Controles e Interação Documentados (`p. 9`)
- **Toque / Ponteiro:** `[DOCUMENTADO — p. 9]` Suíte padrão PG Soft de 15 ações por toque (`Tap`): `SPIN`, `STOP`, `MINUS`, `PLUS`, `TURBO SPIN`, `AUTO SPIN`, `WALLET BALANCE`, `BET AMOUNT`, `WIN AMOUNT`, `SOUND`, `PAYTABLE`, `RULES`, `HISTORY`, `MORE SETTINGS`, `CLOSE`.
- **Parada por área de jogo:** `[DOCUMENTADO — p. 9]` Tocar no botão `SPIN` ou na área do jogo para os cilindros durante o giro.
- **Teclado (PC):** `[DOCUMENTADO — p. 9]` `<Space>` dispara o spin e manter `<Space>` gira continuamente. Demais atalhos de navegação (`Tab`, `Esc`, setas) não constam no documento `[NÃO DOCUMENTADO]`.

## 2. Contraste Visual e Carga Cognitiva
- **`Prize Symbols` (`p. 5, p. 6, p. 7`):** `[INFERIDO]` Texto vermelho/marrom sobre placa dourada brilhante tem contraste moderado em valores menores (`1`, `40`) contra reflexos metálicos; em fundo escuro da Feature (`p. 6, 7`), as placas douradas destacam-se fortemente das células vazias.
- **Pilares laterais neon (`1..10`):** `[INFERIDO — p. 5, p. 6]` Números finos em rosa-claro/branco sobre fundo magenta neon brilhante têm contraste baixo e legibilidade difícil em telas pequenas.
- **Faixa de status branca (`p. 5`):** `[DOCUMENTADO — p. 5]` Texto roxo/preto sobre faixa branca (`"WIN UP TO 5000x!"`, `"31.06"`) apresenta alto contraste, superior ao de fundos vermelhos texturizados `[INFERIDO]`.
- **Sinalização redundante:** `[DOCUMENTADO — p. 3, p. 6]` Durante o bônus, o jogo comunica estado por múltiplos canais visuais simultâneos: contador `"FORTUNE SPIN: 7"`, badge `"5 TO WIN!"`, fundo escuro vazado no grid e exclusividade de `Prize Symbols`.
- **Áudio:** `[DOCUMENTADO — p. 9]` Chave única `SOUND` (ON/OFF); controle granular de volume ou legendas visuais para efeitos não são documentados `[NÃO DOCUMENTADO]`.

## 3. Recomendações de Acessibilidade para CORE_ZERO `[INFERIDO]`
| Critério | Situação na Fonte | Requisito em Protótipo Próprio |
|---|---|---|
| Leitor de tela / ARIA | `[NÃO DOCUMENTADO]` | Anunciar contagem de `Prize Symbols` (`X/5`), soma e spins restantes via `aria-live` |
| Redução de movimento | Fogos de artifício + brilho neon + scroll de bônus (`p. 6`) | Suportar `prefers-reduced-motion: reduce` removendo flashes e partículas |
| Contraste de placas `Prize` | Reflexo dourado sob número vermelho (`p. 5`) | Garantir razão mínima `>= 4.5:1` com contorno sólido nos dígitos |
| Alvos táteis e teclado | Apenas `<Space>` documentado; ícone `≡` compacto (`p. 5, 9`) | Garantir `>= 44x44px` e navegação completa por `Tab`/`Enter`/`Esc` |
| Escopo `14D` | `Auto Spin` e apostas reais no oficial `[DOCUMENTADO — p. 9]` | Sem autoplay, sem aposta em dinheiro real; apenas controles simples |
| Formato monetário | Valores base em `EUR €0.20–€200` `[DOCUMENTADO — p. 4]` | Usar créditos neutros sem representação de moeda real no player CORE_ZERO |
