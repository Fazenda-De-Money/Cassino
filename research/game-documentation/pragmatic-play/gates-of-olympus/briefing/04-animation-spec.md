# 04 — Especificação de Animação e Mecânica: Gates of Olympus™

## 1. Mecânica Principal Documentada (`Scatter Pays` + Multiplicadores)
- **Pagamento em qualquer ponto (`Pay Anywhere`):** Vitórias ocorrem ao obter de `8` a `30` símbolos iguais em qualquer posição ao longo das `6` bobinas (`6×5`), pagando até `50x` `[DOCUMENTADO — web]`.
- **Símbolos Multiplicadores aleatórios:** Podem surgir no jogo base e nas rodadas grátis com valores até `500x` `[DOCUMENTADO — web]`.
- **Ativação do jogo bônus:** `+4` símbolos Scatter ativam o jogo bônus com `15` rodadas grátis `[DOCUMENTADO — web]`.
- **Multiplicador cumulativo total:** Durante as rodadas grátis, sempre que um símbolo multiplicador aparece em uma rodada vencedora, seu valor é somado a um multiplicador cumulativo total e aplicado àquele ganho `[DOCUMENTADO — web]`.
- **Cascata / Tumble:** A remoção de grupos vencedores e queda de novos símbolos é parte estrutural do formato `6×5` Scatter Pays `[INFERIDO]`, embora o resumo em `/pt/` não mencione explicitamente o termo "cascata" `[DOCUMENTADO — web]`.

## 2. Máquina de Estados e Transições Observadas
| Estado / Evento | Comportamento Observado ou Esperado | Classificação |
| :--- | :--- | :--- |
| `WEB_AGE_GATE` | Modal `18+` bloqueia interação com o iframe até clique em `Sim, tenho 18 anos ou mais anos` | `[DOCUMENTADO — web]` |
| `GAME_SPLASH` | Exibe grade `6×5` estática, Zeus à direita, botão `↻`, badge `MEDIUM VOLATILITY` e checkbox `DON'T SHOW NEXT TIME` | `[DOCUMENTADO — web]` |
| `SPLASH_TO_PLAY` | Clique no botão circular `↻` libera o palco interativo e revela o HUD de aposta | `[INFERIDO]` |
| `SPIN_DROP` | Entrada vertical dos 30 símbolos distribuídos nas 6 colunas da matriz | `[NÃO DOCUMENTADO]` |
| `WIN_EVAL_TUMBLE` | Realce dos `8–30` símbolos iguais, remoção e queda dos blocos superiores/novos | `[NÃO DOCUMENTADO]` |
| `MULTIPLIER_APPLY` | Zeus reage à direita e multiplicadores (até `500x`) aplicam-se ao ganho da rodada | `[NÃO DOCUMENTADO]` |
| `FREE_SPINS_MODE` | Transição para `15` rodadas grátis com contador persistente de multiplicador cumulativo | `[NÃO DOCUMENTADO]` |
| `WEB_FULLSCREEN` | Alternância entre contêiner embutido e tela cheia via `Ecrã Inteiro` / `Sair do ecrã inteiro` | `[DOCUMENTADO — web]` |

## 3. Fluxo Detalhado de Rodada e Regras Visuais de Multiplicador
1. **Avaliação de contagem:** Somar ocorrências de cada símbolo nas 30 células sem exigir adjacência ou linhas de pagamento `[DOCUMENTADO — web]`.
2. **Loop de cascata (Base vs Bônus):**
   - No jogo base, os multiplicadores presentes ao final da sequência somam-se e multiplicam o ganho total daquela rodada `[INFERIDO]`.
   - Nas rodadas grátis (`15` giros), sempre que um multiplicador aparece numa rodada vencedora, ele é somado ao multiplicador cumulativo total da sessão bônus e aplicado ao ganho `[DOCUMENTADO — web]`.
3. **Condição de não vitória com multiplicador:** O comportamento visual quando um multiplicador surge sem vitória ou sem cascata premiada é `[NÃO DOCUMENTADO]` na página `/pt/` (o texto especifica aplicação apenas quando aparece numa "rodada vencedora") `[DOCUMENTADO — web]`.
4. **Parâmetros não documentados:**
   - Duração em `ms` de queda por coluna, pausa entre cascatas, contagem numérica e transição para Free Spins: `[NÃO DOCUMENTADO]`.
   - Curvas de easing (`cubic-bezier`, quique/impacto) e FPS alvo: `[NÃO DOCUMENTADO]`.
   - Modos de aceleração (`Turbo Spin`, `Quick Spin`, `Skip`): `[NÃO DOCUMENTADO]`.
   - Ciclo de animação idle de Zeus e das chamas nos braseiros: `[NÃO DOCUMENTADO]`.

## 4. Diretrizes de Implementação de Movimento (CORE_ZERO)
- Estruturar o motor em estados determinísticos e canceláveis: `IDLE` → `DROP_IN` → `EVALUATE_SCATTERS` → (`HIGHLIGHT_MATCH` → `REMOVE_AND_REFILL` em loop) → `APPLY_MULTIPLIERS` → `SETTLE` `[INFERIDO]`.
- Exibir contador fixo do multiplicador acumulado durante o bônus antes de somar novos orbes `[INFERIDO]`.
- Manter partículas de Zeus restritas ao terço direito para não cobrir a coluna `6` `[INFERIDO]`.
- Respeitar `prefers-reduced-motion`: substituir tremores e flashes por realce limpo de borda e crossfades `<= 150ms` `[INFERIDO]`.

## 5. Checklist de Telemetria Visual de Estado
- Garantir que cada estado da máquina (`SPIN_DROP`, `WIN_EVAL_TUMBLE`, `MULTIPLIER_APPLY`, `FREE_SPINS_MODE`) tenha indicador visual claro do valor acumulado da rodada `[INFERIDO]`.
- Evitar bloqueios prolongados de entrada após `SETTLE`: liberar próximo giro assim que o resumo numérico encerrar `[INFERIDO]`.
- Registrar comportamento de retrigger (`+3` ou `+4` Scatters extras durante Free Spins) como `[NÃO DOCUMENTADO]` na captura web atual, não devendo ser inferido sem especificação matemática fechada `[DOCUMENTADO — web]`.
- Separar camada de lógica determinística (resultado da rodada e multiplicadores) da camada de apresentação animada para permitir `skip` instantâneo sem divergência de saldo `[INFERIDO]`.
- Validar que o botão `DON'T SHOW NEXT TIME` persista apenas em preferência local da sessão quando implementado em protótipo `[INFERIDO]`.
- Garantir que `Ecrã Inteiro` mantenha proporção de cena sem esticar ou distorcer os símbolos da grade `6×5` `[INFERIDO]`.
- Registrar estado visual de transição entre o botão `↻` da splash e o primeiro quadro interativo do jogo `[NÃO DOCUMENTADO]`.
- Manter log estruturado local dos eventos visuais (`DROP_IN`, `TUMBLE_STEP`, `MULTIPLIER_SUM`, `BONUS_START`) para depuração determinística `[INFERIDO]`.
- Assegurar que o texto `MEDIUM VOLATILITY` observado na splash não seja confundido com parâmetro matemático final sem validação do paytable interno `[DOCUMENTADO — web]`, `[INFERIDO]`.
- Evitar acúmulo de timers órfãos caso o usuário acione `Voltar para Jogos` durante uma sequência de cascata `[INFERIDO]`.
- Manter separação visual clara entre o valor base da combinação (`8–30` iguais) e o ganho multiplicado após soma dos orbes `[INFERIDO]`.
- Garantir que o estado `FREE_SPINS_MODE` exiba contagem regressiva das `15` rodadas grátis sem obstruir o topo da coluna `6` `[INFERIDO]`.
- Sincronizar animação de queda de reposição (`TUMBLE`) apenas após remoção completa dos símbolos vencedores da etapa anterior `[INFERIDO]`.
- Prevenir duplo disparo de giro por cliques repetidos durante o estado `DROP_IN` ou `WIN_EVAL_TUMBLE` `[INFERIDO]`.
