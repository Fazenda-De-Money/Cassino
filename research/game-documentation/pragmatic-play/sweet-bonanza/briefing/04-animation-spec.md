# 04 — Especificação de Animação e Mecânica: Sweet Bonanza®

## 1. Mecânica Principal Documentada (`Scatter Pays` + Cascata)
- **Pagamento em qualquer lugar (`Pay Anywhere`):** Acerte de `8` a `12 ou mais` símbolos iguais em qualquer lugar nos rodilhos em cascata para ganhar prêmios de até `50x` `[DOCUMENTADO — web]`.
- **Rodilhos em cascata (`Tumble`):** Texto oficial confirma explicitamente "rodilhos em cascata" e "sequência em cascata", onde símbolos vencedores cedem espaço para novas quedas dentro da mesma rodada `[DOCUMENTADO — web]`.
- **Ativação dos Giros Grátis:** De `4` a `6` símbolos Scatter concedem até `100x` e ativam o jogo de bônus com `10 Giros Grátis` `[DOCUMENTADO — web]`.
- **Multiplicadores durante o recurso:** Símbolos multiplicadores com valores entre `2x` e `100x` podem aparecer durante os Giros Grátis `[DOCUMENTADO — web]`.
- **Soma ao final da cascata:** Ao final da sequência em cascata, os valores de todos os símbolos multiplicadores visíveis se somam para multiplicar os ganhos obtidos `[DOCUMENTADO — web]`.

## 2. Máquina de Estados e Transições Observadas
| Estado / Evento | Comportamento Observado ou Esperado | Classificação |
| :--- | :--- | :--- |
| `WEB_AGE_GATE` | Modal `18+` bloqueia o iframe até confirmação (`Sim, sou maior de 18 anos`) | `[DOCUMENTADO — web]` |
| `IFRAME_LOADING` | Contêiner escuro pré-pintura observado no desktop (`slice-desktop-01`) | `[DOCUMENTADO — web]` |
| `GAME_SPLASH` | Palco Candy Land + grade `6×5` + botão `↻` com coroa à direita (`slice-mobile-01`) | `[DOCUMENTADO — web]` |
| `SPLASH_TO_PLAY` | Clique em `↻` inicia o palco interativo e revela controles inferiores | `[INFERIDO]` |
| `SPIN_DROP` | Queda inicial dos 30 símbolos nos 6 rodilhos | `[NÃO DOCUMENTADO]` |
| `CASCADE_LOOP` | Destaque dos `8+` ou `12+` símbolos iguais, remoção (pop) e queda de reposição | `[NÃO DOCUMENTADO]` |
| `FREE_SPINS_BONUS` | Entrada para `10 Giros Grátis` acionada por `4–6` Scatters | `[NÃO DOCUMENTADO]` |
| `MULTIPLIER_SUM` | Multiplicadores `2x`–`100x` somam-se ao término da sequência em cascata no bônus | `[DOCUMENTADO — web]` (regra) / `[NÃO DOCUMENTADO]` (VFX) |

## 3. Diferenças Mecânicas Chave vs Gates of Olympus
- **Faixa de pagamento:** `Sweet Bonanza` destaca `8 a 12 ou mais` símbolos iguais até `50x` (e `4–6` Scatters pagando até `100x`), enquanto `Gates of Olympus` cita `8 a 30` símbolos `[DOCUMENTADO — web]`.
- **Escopo dos multiplicadores:** Em `Sweet Bonanza`, a página especifica multiplicadores de `2x` a `100x` durante o recurso de `10 Giros Grátis` (somados ao fim de cada sequência em cascata), sem acumulador persistente entre giros distintos `[DOCUMENTADO — web]`.
- **Parâmetros não documentados:**
  - Duração em `ms` de queda por rodilho, explosão/pop de frutas e soma dos multiplicadores: `[NÃO DOCUMENTADO]`.
  - Curvas de easing, FPS alvo e modos `Turbo`/`Quick Spin`: `[NÃO DOCUMENTADO]`.
  - Comportamento de retrigger durante os `10 Giros Grátis`: `[NÃO DOCUMENTADO]`.

## 4. Diretrizes de Implementação de Movimento (CORE_ZERO)
- Modelar ciclo determinístico: `IDLE` → `DROP_IN` → `EVALUATE_PAY_ANYWHERE` → (`POP_MATCH` → `CASCADE_DROP` em loop) → `SUM_ROUND_MULTIPLIERS` (quando em bônus) → `SETTLE` `[INFERIDO]`.
- Exibir soma visual clara dos multiplicadores (`2x + 10x = 12x`) apenas ao término da última cascata da rodada, refletindo fielmente a regra descrita na página `[DOCUMENTADO — web]`, `[INFERIDO]`.
- Evitar sobrecarga visual em sequência longa de cascatas: manter ritmo constante e suportar `prefers-reduced-motion` com transições curtas (`<= 150ms`) `[INFERIDO]`.
- Garantir limpeza de timers caso o jogador clique em `Voltar para Jogos` ou `Tela Cheia` durante a animação `[INFERIDO]`.

## 5. Checklist de Telemetria Visual e Regras de Bônus
- Registrar visualmente quando `4`, `5` ou `6` Scatters ativam os `10 Giros Grátis` e concedem pagamento direto de até `100x` `[DOCUMENTADO — web]`.
- Diferenciar claramente no HUD o ganho parcial acumulado durante a sequência em cascata e o total final multiplicado após a soma de `2x`–`100x` `[DOCUMENTADO — web]`, `[INFERIDO]`.
- Evitar bloqueio de cliques no botão de giro após conclusão do último tumble, permitindo ritmo contínuo ao jogador `[INFERIDO]`.
- Garantir que multiplicadores que surgem em rodadas sem combinação vencedora não sejam somados indevidamente (`[NÃO DOCUMENTADO]` comportamento visual nessa condição na página `/br/`) `[DOCUMENTADO — web]`, `[INFERIDO]`.
- Separar o cálculo determinístico da cascata da animação quadro a quadro para viabilizar `skip` instantâneo sem dessincronizar saldo `[INFERIDO]`.
- Documentar estado de carregamento pré-pintura observado no desktop (`IFRAME_LOADING`) para assegurar que o player `CORE_ZERO` exiba feedback de progresso em conexões ou dispositivos lentos `[DOCUMENTADO — web]`, `[INFERIDO]`.
- Prevenir disparos múltiplos em `SPIN` caso o usuário toque repetidamente durante a fase de queda ou explosão de frutas `[INFERIDO]`.
- Manter rastro visual breve na trajetória dos multiplicadores até o totalizador da rodada quando não estiver em modo `reduced-motion` `[INFERIDO]`.
- Registrar que regras de `Ante Bet` / compra de Giros Grátis são `[NÃO DOCUMENTADO]` nesta captura de marketing `[DOCUMENTADO — web]`.
- Validar que o botão `↻` da splash transicione suavemente para o palco ativo sem flash branco ou salto de proporção `[INFERIDO]`.
- Isolar partículas de fundo (nuvens ou doces) em camada `Z1` com movimento sutil ou estático para preservar clareza na leitura das 30 células `[INFERIDO]`.
- Garantir encerramento limpo de áudio e animações ao sair da rota do jogo `[INFERIDO]`.
- Registrar sequência visual de entrada dos rodilhos em cascata: após remoção dos `8–12+` símbolos iguais, os blocos superiores caem por gravidade antes de novas frutas entrarem pelo topo `[INFERIDO]`.
- Exibir indicador discreto do total de símbolos iguais encontrados durante cada passo da cascata para transparência de leitura `[INFERIDO]`.
- Evitar atraso perceptível entre o fechamento da splash (`↻`) e o primeiro giro disponível ao jogador `[INFERIDO]`.
- Assegurar que a soma dos multiplicadores (`2x`–`100x`) ao final da sequência em cascata exiba claramente o fator agregado antes da atualização do saldo `[DOCUMENTADO — web]`, `[INFERIDO]`.
- Prever pausa segura ao alternar aba ou minimizar o navegador mobile durante uma cascata em andamento `[INFERIDO]`.
