# 05 — Layout Responsivo: Pinata Wins

## Resolução Alvo e Plataformas
- **Resolução ótima declarada:** `1080 × 2340 px` com aspect ratio obrigatório `19.5:9` (orientação *portrait* mobile-first) `[DOCUMENTADO — p. 4]`.
- **Plataformas suportadas:** `iOS`, `Android`, `HTML5`, `MacOS`, `Windows` `[DOCUMENTADO — p. 4]`.

## Distribuição Vertical da Viewport (19.5:9)
| Zona Vertical | Proporção Est. | Conteúdo (Main Game) | Conteúdo (Free Spins) | Origem |
|---|---|---|---|---|
| Topo Festivo (`~0%–28%`) | ~28% | Bandeirinhas, flores e Piñata burrinho (`xN`) | Entardecer roxo + Piñata estrela (`xN`) | `[DOCUMENTADO — p. 3, 5, 8]` / `[INFERIDO]` |
| Grade `5×3` (`~28%–67%`) | ~39% | `5×3` rolos + indicadores laterais de linha | Idem com destaque de multiplicadores | `[DOCUMENTADO — p. 3, 5, 7]` / `[INFERIDO]` |
| Faixa Ação (`~67%–76%`) | ~9% | Botão `Feature Buy` + faixa turquesa com maracas | Faixa turquesa (`Win 50.00`) sem compra | `[DOCUMENTADO — p. 3, 8, 9]` / `[INFERIDO]` |
| Telemetria (`~76%–81%`) | ~5% | `Balance`, `Bet`, `Win` com ícones | Idem | `[DOCUMENTADO — p. 5, 8, 11]` / `[INFERIDO]` |
| Dock Base (`~81%–100%`) | ~19% | `TURBO`, `-`, `SPIN`, `+`, `AUTO`, `=` | Painel `Remaining Free Spin: N` | `[DOCUMENTADO — p. 5, 8, 11]` / `[INFERIDO]` |

## Adaptação entre Viewports (Mobile, Tablet e Desktop)
- **Mobile `19.5:9` (`1080×2340`):** Ocupa 100% da altura sem cortes, reservando ~28% para a Piñata suspensa e ~39% para o grid `5×3` `[DOCUMENTADO — p. 4, 5]` / `[INFERIDO]`.
- **Mobile `16:9` / Tablets:** Em telas com menor razão altura/largura, recomenda-se escala proporcional centrada (*letterbox* lateral) para preservar tanto a visibilidade da Piñata quanto o botão `Feature Buy` e o dock inferior `[INFERIDO]`.
- **Desktop (`HTML5`, `MacOS`, `Windows`):** Mantém viewport vertical centralizada; suporta `<Space>` para iniciar giro, segurar `<Space>` para giros contínuos até soltar e clique sobre a área do jogo para parar os rolos `[DOCUMENTADO — p. 11]` / `[INFERIDO]`.

## Comportamento de Modais e Submenus
- **`Feature Buy` (`p. 9`):** Botão ancorado acima da faixa de mensagem; abre modal central sobre escurecimento do grid, exibindo `COST` dinâmico (`450.00` para aposta `6.00`, equivalente a `75x`) com `Cancel` e `Start` `[DOCUMENTADO — p. 9]` / `[INFERIDO]`.
- **`Maximum Win` (`p. 9`):** Modal escuro centrado com valor ganho (`500,000.00!`) e botão único `OK` `[DOCUMENTADO — p. 9]`.
- **`BET AMOUNT` & `AUTO SPIN` (`p. 11`):** Listas roláveis para `Bet Size` (`0.01, 0.1, 0.5`), `Bet Level` (`1..10`), `Bet Amount` (`€0.20..€100`), `Max Bet`, e menu `MORE SETTINGS` (`≡`) com `SOUND`, `PAYTABLE`, `RULES`, `HISTORY` (com filtro por data) e `CLOSE` (`X`) `[DOCUMENTADO — p. 4, 11]`.

## Lacunas Documentais
- Breakpoints CSS/canvas exatos, suporte a *landscape* nativo e margens `safe-area-inset`: `[NÃO DOCUMENTADO]`.
