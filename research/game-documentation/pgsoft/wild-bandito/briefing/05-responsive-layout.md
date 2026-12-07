# 05 — Layout Responsivo: Wild Bandito

## Resolução Alvo e Plataformas
- **Resolução ótima declarada:** `1080 × 2340 px` com aspect ratio obrigatório `19.5:9` (orientação *portrait* mobile-first) `[DOCUMENTADO — p. 4]`.
- **Plataformas suportadas:** `iOS`, `Android`, `HTML5`, `MacOS`, `Windows` `[DOCUMENTADO — p. 4]`.

## Distribuição Vertical da Viewport (19.5:9)
| Zona Vertical | Proporção Est. | Conteúdo (Main Game) | Conteúdo (Free Spins) | Origem |
|---|---|---|---|---|
| Cabeçalho (`~0%–22%`) | ~22% | Trilho `∞ / x1 / x2` + caveira | Trilho `x10 / x11 / x12` + velas acesas extras | `[DOCUMENTADO — p. 5, 8]` / `[INFERIDO]` |
| Faixa Status (`~22%–26%`) | ~4% | `WIN UP TO 1,024 WAYS!` / `WIN X.XX` | `WIN 451.00` / `WIN 3,300.00` | `[DOCUMENTADO — p. 5, 8]` / `[INFERIDO]` |
| Grade `5×4` (`~26%–76%`) | ~50% | `5×4` símbolos + velas na base | `5×4` com `C3` todo Gold Framed | `[DOCUMENTADO — p. 3, 5]` / `[INFERIDO]` |
| Telemetria (`~76%–81%`) | ~5% | `Balance`, `Bet`, `Win` com ícones | Idem (`Balance`, `Bet`, `Win`) | `[DOCUMENTADO — p. 5, 8]` / `[INFERIDO]` |
| Dock Base (`~81%–100%`) | ~19% | `TURBO`, `-`, `SPIN`, `+`, `AUTO`, `=` | Painel `REMAINING FREE SPIN: N` | `[DOCUMENTADO — p. 5, 8]` / `[INFERIDO]` |

## Adaptação entre Viewports (Mobile, Tablet e Desktop)
- **Mobile `19.5:9` (`1080×2340`):** O layout preenche a tela inteira sem margens laterais, dedicando ~50% da altura ao grid `5×4` para manter legibilidade de 20 células simultâneas `[DOCUMENTADO — p. 4, 5]` / `[INFERIDO]`.
- **Mobile `16:9` / Tablets:** Como o aspect ratio requerido é `19.5:9`, telas mais largas exigem contenção proporcional (*letterbox* lateral ou escala centrada) para não cortar o trilho de multiplicadores no topo nem o dock inferior `[INFERIDO]`.
- **Desktop (`HTML5`, `MacOS`, `Windows`):** Mantém o canvas vertical centralizado; suporta tecla `<Space>` para iniciar giro, segurar `<Space>` para giros contínuos até soltar, e clique sobre a área do jogo para parada antecipada `[DOCUMENTADO — p. 10]` / `[INFERIDO]`.

## Comportamento de Submenus e Painéis Deslizantes
- **`BET AMOUNT`:** Abre painel deslizante com seletores roláveis para `Bet Size` (`0.01, 0.05, 0.1`), `Bet Level` (`1..10`), `Bet Amount` (`€0.20` a `€20`) e botão `Max Bet` para máximo imediato `[DOCUMENTADO — p. 4, 10]`.
- **`AUTO SPIN`:** Permite escolher número de giros e expandir (`More`) 3 regras de parada automática por saldo/ganho `[DOCUMENTADO — p. 10]`.
- **`MORE SETTINGS` (`≡`):** Agrupa `SOUND`, `PAYTABLE`, `RULES`, `HISTORY` (com rolagem incremental e calendário por data) e `CLOSE` (`X`) para retornar ao Main Game `[DOCUMENTADO — p. 10]`.

## Lacunas Documentais
- Breakpoints CSS/canvas exatos, suporte a orientação *landscape* nativa e margens de `safe-area-inset` (notch / Dynamic Island): `[NÃO DOCUMENTADO]`.
