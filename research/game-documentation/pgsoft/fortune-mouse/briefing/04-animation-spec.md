# 04 — Especificação de Animações: Fortune Mouse

## 1. Fluxo de Estados e Transições Visuais
1. **Splash → Main Game:** A tela inicial (`Splash Screen`) desaparece em *fade out* para revelar a cena principal com os 3 cilindros e o rato na zona inferior `[DOCUMENTADO — p. 5]`.
2. **Idle / Spin Normal:** Os 3 cilindros giram verticalmente (`Standard Spinning Reels`) e podem ser interrompidos antecipadamente por toque no botão `SPIN` ou na área do jogo `[DOCUMENTADO — p. 4, 9]`.
3. **Trigger da Fortune Mouse Feature:** Em qualquer giro, enquanto os cilindros giram, **3 símbolos Wild são adicionados ao cilindro central (Reel 2)**; o Rato surge no topo do telhado, o banner exibe `"Fortune Mouse Feature!"` + `"Respin Until Win"` e os **cilindros 1 e 3 entram em respin contínuo** até ocorrer uma vitória `[DOCUMENTADO — p. 3, 6]`.
4. **Resolução de Ganho e Máximo (`1000x`):** Símbolos vencedores recebem destaque dourado e valor sobreposto (ex. `750.00` na linha 1); com 9 Wilds (`Full Screen Wilds`), dispara o overlay `Super MegaWin` e atualiza o painel `WIN` `[DOCUMENTADO — p. 5, 7]`.

## 2. Catálogo de Animações por Elemento
| Elemento | Comportamento Observado / Inferido | Gatilho | Status |
| :--- | :--- | :--- | :--- |
| Splash Screen | Fade out suave para entrada na grade | Carregamento / toque | `[DOCUMENTADO — p. 5]` |
| Cilindros 1, 2, 3 | Giro vertical com motion blur; `Turbo Spin` reduz duração no Main Game | Botão `SPIN` / `<Space>` | `[DOCUMENTADO — p. 6, 9]` |
| Reel 2 (Feature) | Preenchimento vertical com 3 Wilds empilhados + brilho dourado contínuo | Trigger aleatório durante spin | `[DOCUMENTADO — p. 3, 6]` |
| Reels 1 e 3 (Feature) | Respins sucessivos mantendo Reel 2 travado até formar linha vencedora | Ausência de ganho no respin | `[DOCUMENTADO — p. 3, 6]` |
| Rato da Fortuna | Animação idle na base (Main Game) e transição/aparição no topo (Feature) | Mudança de estado Base ↔ Feature | `[DOCUMENTADO — p. 5, 6]` / `[INFERIDO]` |
| Botão Spin | Rotação/pulso luminoso dourado durante o giro e respin ativo | Estado `spinning` | `[DOCUMENTADO — p. 6]` / `[INFERIDO]` |
| Linhas e Símbolos | Contorno luminoso dourado, partículas e exibição numérica no centro da linha | Vitória na(s) linha(s) 1–5 | `[DOCUMENTADO — p. 5, 7]` |
| `Big / Mega / Super Mega Win` | Limiares `x20–x35`, `x35–x50`, `>= x50`; explosão de moedas, fogos e contador | Multiplicador de ganho | `[DOCUMENTADO — p. 4, 7]` |

## 3. Estados do Banner Central e Feedback ao Jogador
| Estado | Texto / Elemento Exibido no Banner | Status |
| :--- | :--- | :--- |
| `IDLE` / Rotativo | `"Reels respin until win in Fortune Mouse!"` / `"Win up to 1000x with full screen Wilds!"` | `[DOCUMENTADO — p. 5, 7]` |
| `FEATURE_ACTIVE` | `"Fortune Mouse Feature!"` + placa grande `"Respin Until Win"` | `[DOCUMENTADO — p. 3, 6]` |
| `WIN_REGULAR` | `"WIN 750.00"` (faixa vermelha/ouro abaixo dos cilindros) | `[DOCUMENTADO — p. 5]` |
| `WIN_MAX` | Overlay `"Super MegaWin"` + `"250,000.00"` seguido de `"WIN 250,000.00"` | `[DOCUMENTADO — p. 7]` |

## 4. Parâmetros Temporais e Curvas (Gaps)
- **Durações em ms / FPS / Easing:** O PDF não especifica milissegundos exatos de giro, parada por cilindro, respin ou *easing curves* `[NÃO DOCUMENTADO]`.
- **Diferença Turbo:** Documenta apenas que `TURBO SPIN` reduz a duração dos giros no Main Game `[DOCUMENTADO — p. 9]`.
- **Sincronia Áudio-Visual:** Efeitos sonoros associados a cada transição não são detalhados no texto `[NÃO DOCUMENTADO]`.
