# 04 — Especificação de Animações: Fortune Dragon

## 1. Fluxo de Estados e Transições Visuais
1. **Splash → Main Game:** A Splash Screen desaparece em *fade out* para iniciar o jogo base com a grade 3×3 e o Multiplier Reel inferior `[DOCUMENTADO — p. 5]`.
2. **Spin Base + Multiplier Reel:** Ao girar os 3 cilindros principais, o **Multiplier Reel inferior gira em paralelo** revelando `blank`, `x2`, `x5` ou `x10`; caso revele multiplicador e haja ganho, o multiplicador salta para o centro e multiplica todos os ganhos antes do pagamento `[DOCUMENTADO — p. 6]`.
3. **Trigger da Fortune Dragon Feature (8 Fortune Spins):** Pode disparar aleatoriamente enquanto os cilindros giram; exibe splash modal com esfera dourada `8 Fortune Spins` e faixa `"GUARANTEED 2 OR 3 MULTIPLIERS!"`, movendo o Multiplier Reel expandido para o topo `[DOCUMENTADO — p. 3, 7]`.
4. **Somas na Feature e Max Win (`2500x`):** Os 2 ou 3 multiplicadores revelados no topo somam-se (ex. `x5 + x10 + x2 = x17` em destaque grande); ao atingir `2500x` da aposta, o giro encerra imediatamente com modal de limite máximo `[DOCUMENTADO — p. 7, 9]`.

## 2. Catálogo de Animações por Elemento
| Elemento | Comportamento Observado / Inferido | Gatilho | Status |
| :--- | :--- | :--- | :--- |
| Cilindros 3×3 | Giro vertical padrão; interrompível por toque; `Turbo Spin` encurta duração | `SPIN` / `<Space>` | `[DOCUMENTADO — p. 4, 11]` |
| Multiplier Reel (Base) | Rotação vertical com *motion blur* na esfera facetada até travar em `blank/x2/x5/x10` | Todo giro do Main Game | `[DOCUMENTADO — p. 3, 6]` |
| Pop-up de Multiplicador | Valor `x2`/`x5`/`x10` escala para cima entre grade e esfera; `TOTAL WIN` atualiza valor | Ganho + multiplicador ativo | `[DOCUMENTADO — p. 6, 8]` |
| Transição Feature | Esfera `8 Fortune Spins` central + recolhimento de controles para `Fortune Spin: N` | Trigger aleatório durante spin | `[DOCUMENTADO — p. 3, 7]` |
| Multiplier Reel (Feature) | 3 slots independentes no topo revelando 2 ou 3 multiplicadores + fusão na soma (`x17`) | Cada um dos 8 Fortune Spins | `[DOCUMENTADO — p. 7]` |
| Toggle `SURE WIN` | Troca visual `OFF` → `ON` verde + exibição do banner `GUARANTEED WIN EVERY SPIN!` | Toque do jogador (`5x` bet) | `[DOCUMENTADO — p. 8]` |
| Dragão Mascote | Expressão reativa e iluminação sincronizada com multiplicadores e ganhos | Idle / Multiplicador / Feature | `[DOCUMENTADO — p. 6, 7]` / `[INFERIDO]` |
| `Big / Mega / Super Mega Win` | Limiares `x20–x35`, `x35–x50`, `>= x50`; modal limite em `2500x` com botão `OK` | Multiplicador de prêmio | `[DOCUMENTADO — p. 4, 9]` |

## 3. Estados do Ticker e Modais
| Estado | Mensagem / Visual Exibido | Status |
| :--- | :--- | :--- |
| `IDLE` / `SURE_WIN_ON` | `"FORTUNE DRAGON FEATURE MAY BE RANDOMLY..."` / `"GUARANTEED WIN EVERY SPIN! BET 1,250.00"` | `[DOCUMENTADO — p. 6, 8]` |
| `FEATURE_INTRO` | Esfera `8 Fortune Spins` + `"GUARANTEED 2 OR 3 MULTIPLIERS!"` | `[DOCUMENTADO — p. 7]` |
| `FEATURE_SPIN` | Soma `x17` no topo, `WIN 200.00` → `TOTAL WIN 3,400.00` e rodapé `Fortune Spin: 4` | `[DOCUMENTADO — p. 7]` |
| `MAX_WIN_CAP` | Modal `"The maximum win limit has been reached! You have won 625,000.00!"` + `OK` | `[DOCUMENTADO — p. 9]` |

## 4. Parâmetros Temporais e Curvas (Gaps)
- **Timings / FPS / Easing:** Durações exatas em milissegundos, curvas de desaceleração dos cilindros e atraso entre paradas do Multiplier Reel não constam no PDF `[NÃO DOCUMENTADO]`.
- **Nota de Regra (`Sure Win Bet`):** A garantia de vitória aplica-se a cada giro base, excluindo os giros da Fortune Spin `[DOCUMENTADO — p. 8]`.
