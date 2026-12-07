# 03 — Inventário de Assets: Lucky Neko (`pgsoft/lucky-neko`)

## 1. Símbolos de Jogo (`[DOCUMENTADO — pp. 5, 6, 10]`)
| ID / Nome | Categoria | Tamanhos / Ocupação | Pagamento (3 / 4 / 5 / 6) | Origem |
|---|---|---|---|---|
| `Scatter` (Moedas *Koban* `千万両`) | Especial | `1x1` ou `1x2` observado na `p. 5`; aparece em todos os rolos | Gatilho FS (4+ = 10 FS +2/extra) | `[DOCUMENTADO — pp. 5, 8, 10]` |
| `Wild` (Portal *Torii* + moedas) | Especial | `1x1`, `1x2`, `1x3`, `1x4`; somente cilindros `2, 3, 4, 5` | Substitui todos exceto Scatter | `[DOCUMENTADO — pp. 5, 10]` |
| `Cat` (*Maneki-neko* dourado/branco) | Premium 1 | `1x1` a multi-espaço (ex. `1x2` c/ badge `x2`) | `30 / 40 / 50 / 80` | `[DOCUMENTADO — pp. 7, 10]` |
| `Taiko Drum` (Tambor japonês) | Premium 2 | `1x1` a multi-espaço nos rolos `2..5` | `20 / 25 / 30 / 50` | `[DOCUMENTADO — pp. 9, 10]` |
| `Red Lantern` (Lanterna japonesa) | Premium 3 | `1x1` a multi-espaço | `10 / 25 / 30 / 40` | `[DOCUMENTADO — pp. 5, 10]` |
| `Sensu Fan` (Leque roxo) | Médio 1 | `1x1` a multi-espaço | `8 / 15 / 20 / 30` | `[DOCUMENTADO — pp. 3, 10]` |
| `Salmon Nigiri` (Sushi salmão) | Médio 2 | `1x1` a multi-espaço | `6 / 10 / 12 / 15` | `[DOCUMENTADO — pp. 3, 10]` |
| `Maki Roll` (Sushi duplo) | Médio 3 | `1x1` a multi-espaço | `6 / 10 / 12 / 15` | `[DOCUMENTADO — pp. 5, 10]` |
| `A` (Laranja) | Baixo 1 | `1x1` a multi-espaço | `4 / 6 / 8 / 10` | `[DOCUMENTADO — p. 10]` |
| `K` (Vermelho) | Baixo 2 | `1x1` a multi-espaço | `4 / 6 / 8 / 10` | `[DOCUMENTADO — p. 10]` |
| `Q` (Roxo) | Baixo 3 | `1x1` a multi-espaço | `1 / 2 / 3 / 4` | `[DOCUMENTADO — p. 10]` |
| `J` (Azul) | Baixo 4 | `1x1` a multi-espaço | `1 / 2 / 3 / 4` | `[DOCUMENTADO — p. 10]` |
| `10` (Verde) | Baixo 5 | `1x1` a multi-espaço | `1 / 2 / 3 / 4` | `[DOCUMENTADO — p. 10]` |

## 2. Variantes de Estado e Overlays de Símbolo
- **Silver Frame (*Wilds-on-the-Way* estágio 1)**: Moldura metálica prateada aplicada a símbolos de `2` a `4` espaços nos cilindros `2, 3, 4 e 5` `[DOCUMENTADO — p. 6]`.
- **Gold Frame (*Wilds-on-the-Way* estágio 2)**: Moldura dourada brilhante assumida pelo símbolo aleatório após vitória com moldura prateada `[DOCUMENTADO — p. 6]`.
- **Wild Escalado (`1x1`..`1x4`)**: Quatro artes dedicadas exibidas na `p. 5`, preenchendo progressivamente o portal *Torii* com mais moedas *koban* conforme a altura (`1` a `4` linhas) `[DOCUMENTADO — p. 5]`.
- **Badge `x2` do Gato**: Selo vermelho/dourado no canto inferior do símbolo *Maneki-neko* sinalizando bônus `+2` de multiplicador `[DOCUMENTADO — pp. 7, 9]`.

## 3. Assets de Cenário, Modais e Controles (`[DOCUMENTADO — pp. 1, 3, 5, 8, 9, 11]`)
- **Cenário**: Galhos de *sakura*, pétalas em queda, portal *Torii*, ponte rosada (Splash), corda *shimenawa* com 5 *shide*, lanternas laterais com patinha (FS) `[DOCUMENTADO — pp. 3, 5, 8, 9]`.
- **Modais e CTA**: Botão `FEATURE BUY` azul/dourado, modal `FEATURE BUY` (`COST`, `CANCEL`, `START`), modal `10 FREE SPINS WON` (`START`), overlay `SUPER MEGA WIN` `[DOCUMENTADO — pp. 3, 8, 9]`.
- **Controles principais (`p. 11`)**:
  - `SPIN` (disco dourado com corda vermelho-branca e 2 sinos) e `STOP` (contador vermelho/ouro de Auto Spin).
  - `TURBO` (raio), `MINUS (-)`, `PLUS (+)`, `AUTO` (play circular), `MORE SETTINGS` (`≡`), `CLOSE` (`X`).
- **Ícones de menu e HUD (`p. 11`)**:
  - `WALLET BALANCE` (carteira), `BET AMOUNT` (moeda `$`), `WIN AMOUNT` (faixa `WIN`).
  - `SOUND` (alto-falante), `PAYTABLE` (gráfico), `RULES` (documento), `HISTORY` (setas circulares com `WIN`).

## 4. Lacunas de Inventário
- **Dimensões exatas em px, sprite sheets e atlas**: `[NÃO DOCUMENTADO]` (PDF contém apenas screenshots proporcionais e resolução ótima `1080x2340` `[DOCUMENTADO — p. 4]`).
- **Áudio (BGM / SFX)**: `[NÃO DOCUMENTADO]` (apenas existência de toggle `SOUND ON/OFF` na `p. 11`).
- **Assets de partículas/VFX isolados**: `[NÃO DOCUMENTADO]` (observados apenas compostos nos screenshots de `pp. 6–8`).
