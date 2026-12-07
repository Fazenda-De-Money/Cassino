# 02 — Composição de Cena: Lucky Neko (`pgsoft/lucky-neko`)

## 1. Geometria da Grade e Regras Visuais
- **Estrutura de rolos**: `6 cilindros` verticais de altura `5 linhas` equivalentes + `1 rolo adicional horizontal` posicionado acima dos cilindros `2, 3, 4 e 5` `[DOCUMENTADO — p. 4]`.
- **Divisão dinâmica de altura**: Nos cilindros `2, 3, 4 e 5`, símbolos podem ocupar `1, 2, 3 ou 4` espaços verticais (`[DOCUMENTADO — pp. 5, 6, 10]`), variando as combinações de `2,025` até `32,400 ways` (`base bet 20`) `[DOCUMENTADO — pp. 4, 10]`. Cilindros `1` e `6` mantêm 5 posições `1x1` `[INFERIDO — observado nas pp. 3, 5–9]`.
- **Rolo superior (`4x1`)**: Exibe sempre `4` células `1x1` (uma acima de cada cilindro interno `2..5`), integrando a contagem de *ways* da esquerda para a direita `[DOCUMENTADO — pp. 3, 5–10]`.

## 2. Diagrama ASCII da Cena (Main Game & Free Spins — Portrait `19.5:9`)
```text
+--------------------------------------------------+  0%
| [Sakura]        [ 3,375 WAYS ]         [Sakura]  |  <- Placa superior dinâmica de Ways
|         +------+------+------+------+            |
|         | R2-T | R3-T | R4-T | R5-T |            |  <- Rolo adicional horizontal (4x1)
+---------+------+------+------+------+------------+
| R1 (5)  | R2   | R3   | R4   | R5   | R6 (5)     |
| [1x1]   | [2x] | [1x] | [3x] | [1x] | [1x1]      |  <- Cilindros 1..6 (5 linhas eq.)
| [1x1]   |      | [1x] |      | [2x] | [1x1]      |     com molduras prata/ouro nos
| [1x1]   | [1x] | [2x] |      |      | [1x1]      |     cilindros 2..5 (Wilds-on-the-Way)
| [1x1]   | [1x] |      | [1x] | [1x] | [1x1]      |     e símbolos multi-espaço (1..4)
| [1x1]   | [1x] | [1x] | [1x] | [1x] | [1x1]      |
+---------+------+------+------+------+------------+
|    [ EACH [Cat] AWARDS X2 MULTIPLIER! ]          |  <- Faixa de status / WIN XX.XX / TOTAL WIN
+--------------------------------------------------+
| ~~~~~~~ Shimenawa + Shide (corda & papel) ~~~~~~ |  <- Main Game: botão [FEATURE BUY]
|   (Em Free Spins: [Lantern] [ x12 ] [Lantern]    |     Free Spins: caixa luminosa com
|                   REMAINING FREE SPIN  [ 5 ] )   |     multiplicador + giros restantes
+--------------------------------------------------+
| [Wallet €24,589] | [Bet €20.00] | [Win €0.00]    |  <- Barra informativa HUD (3 colunas)
+--------------------------------------------------+
| (Turbo)   (-)   (( SPIN c/ sinos ))   (+)  (Auto)|  <- Deck de controle + menu [=]
+--------------------------------------------------+ 100%
```
*(Estrutura reconstruída diretamente das capturas das `[DOCUMENTADO — pp. 3, 5, 6, 7, 8, 9]`; porcentagens verticais `[INFERIDO]`.)*

## 3. Tabela de Camadas Z (Ordem de Empilhamento)
| Z-Index | Camada | Conteúdo e Comportamento | Origem |
|---:|---|---|---|
| `0` | Fundo / Céu | Galhos de *sakura* superiores, pétalas caindo, telhado tradicional e cenário do santuário | `[DOCUMENTADO — pp. 1, 5]` |
| `1` | Moldura dos Rolos | Borda bege/dourada, divisórias verticais e painéis internos coloridos por coluna | `[DOCUMENTADO — pp. 3, 5, 6]` |
| `2` | Símbolos Base | `10..A`, *Maki*, *Nigiri*, *Sensu*, *Lanterna*, *Taiko*, *Cat* (`x2`), *Scatter* e *Wild* | `[DOCUMENTADO — pp. 5, 7, 10]` |
| `3` | Molduras de Estado | Borda prateada ou dourada + halo brilhante em símbolos `2..4` nos cilindros `2..5` | `[DOCUMENTADO — p. 6]` |
| `4` | Efeitos de Ganho / Cascata | Explosão de pétalas/faíscas rosa-douradas, overlay central `x2` do *Cat* e banner `WIN` | `[DOCUMENTADO — pp. 6, 7]` |
| `5` | Painel Inferior Temático | Corda *shimenawa* + *shide* + `FEATURE BUY` (Base) ou caixa `x12`/`x24` + `REMAINING FREE SPIN` (FS) | `[DOCUMENTADO — pp. 3, 8, 9]` |
| `6` | HUD Permanente | Barra de saldo/aposta/ganho (`€`) e deck (`TURBO`, `-`, `SPIN`, `+`, `AUTO`, `=`) | `[DOCUMENTADO — pp. 3, 9, 11]` |
| `7` | Overlays Modais | Splash screen, `10 FREE SPINS WON`, modal `FEATURE BUY` (`COST 750.00`), `SUPER MEGA WIN` | `[DOCUMENTADO — pp. 5, 8, 9]` |

## 4. Transições de Estado da Cena
- **Main Game Padrão (`pp. 3, 5, 6, 7`)**: Faixa *shimenawa* com 5 *shide* brancos; multiplicador inicia em `x1` e só aparece em overlay central ao surgir símbolo *Cat*.
- **Main Game c/ Feature Buy (`p. 9`)**: Botão `FEATURE BUY` centralizado sobre a faixa *shimenawa*; ao clicar, escurece toda a cena e abre diálogo `COST 750.00`.
- **Free Spins (`pp. 3, 8`)**: Remove *shimenawa* e botões de aposta/giro durante a rolagem automática para destacar o multiplicador persistente (`x12`, `x24`) entre lanternas e `REMAINING FREE SPIN`.
