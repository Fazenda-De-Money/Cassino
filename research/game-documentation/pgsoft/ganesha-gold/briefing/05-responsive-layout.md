# 05 — Layout Responsivo: Ganesha Gold

## Resolução Alvo e Plataformas
- **Resolução ótima declarada:** `1080 × 2340 px` com aspect ratio obrigatório `19.5:9` (orientação *portrait* mobile-first) `[DOCUMENTADO — p. 4]`.
- **Plataformas suportadas:** `iOS`, `Android`, `HTML5`, `MacOS`, `Windows` `[DOCUMENTADO — p. 4]`.

## Distribuição Vertical da Viewport (19.5:9)
| Zona Vertical | Proporção Est. | Conteúdo (Main Game) | Conteúdo (Free Spins) | Origem |
|---|---|---|---|---|
| Título (`~0%–3%`) | ~3% | `Ganesha Gold` discreto no topo | Idem | `[DOCUMENTADO — p. 3, 5]` / `[INFERIDO]` |
| Nicho Topo (`~3%–36%`) | ~33% | Templo + Ganesha em lótus | Ganesha + mandala + `x2..x20` + barra `3 Wilds` | `[DOCUMENTADO — p. 3, 5, 6]` / `[INFERIDO]` |
| Faixa Status (`~36%–41%`) | ~5% | `WIN UP TO 243 WAYS!` / gatilho | `WIN 273.00` / `WIN 1,350.00` | `[DOCUMENTADO — p. 3, 5, 6]` / `[INFERIDO]` |
| Grade `5×3` (`~41%–77%`) | ~36% | `5×3` rolos com divisórias douradas | Idem (com brilho de Wild/vitória) | `[DOCUMENTADO — p. 3, 5, 6]` / `[INFERIDO]` |
| Dock Controles (`~77%–94%`) | ~17% | Voltar, `Spin Options`, `SPIN`, `Bet`, `≡` | Painel `REMAINING FREE SPIN: N` | `[DOCUMENTADO — p. 3, 5, 6]` / `[INFERIDO]` |
| Rodapé (`~94%–100%`) | ~6% | `Balance €1,000.00` / `Win €0.00` | Idem | `[DOCUMENTADO — p. 3, 5, 6]` / `[INFERIDO]` |

## Divergência Documentada e Adaptação entre Viewports
- **Screenshots vs. Manual (`p. 3, 5, 6` vs. `p. 8`):** As capturas exibem o **dock clássico compacto** (`Spin Options`, `Bet`, `≡`), enquanto a seção `4.1` lista os ícones padronizados (`MINUS`, `PLUS`, `TURBO SPIN`, `AUTO SPIN`, `MORE SETTINGS`, etc.) `[DOCUMENTADO — p. 3, 5, 6, 8]`.
- **Mobile `19.5:9` vs. `16:9` / Tablet:** O layout `19.5:9` aproveita a altura extra para acomodar Ganesha sentado acima da grade `5×3`; em telas menos alongadas, recomenda-se escala proporcional centrada (*letterbox* lateral) para não comprimir o nicho do personagem `[INFERIDO]`.
- **Desktop (`HTML5`, `MacOS`, `Windows`):** Mantém canvas vertical centralizado; suporta `<Space>` para iniciar giro, segurar `<Space>` para giros contínuos até soltar e clique sobre a área do jogo para parar os rolos `[DOCUMENTADO — p. 8]` / `[INFERIDO]`.

## Comportamento de Submenus e Painéis Deslizantes
- **`BET AMOUNT`:** Abre seleção rolável para `Bet Size` (`0.01, 0.05, 0.1`), `Bet Level` (`1..10`), `Bet Amount` (`€0.30..€30`) e atalho `Max Bet` `[DOCUMENTADO — p. 4, 8]`.
- **`AUTO SPIN` & `HISTORY`:** `Auto Spin` expande opções de parada automática via `More`; `HISTORY` usa rolagem contínua e filtro de datas por ícone de calendário `[DOCUMENTADO — p. 8]`.

## Lacunas Documentais
- Breakpoints CSS/canvas exatos, suporte a modo *landscape* nativo e margens `safe-area-inset`: `[NÃO DOCUMENTADO]`.
