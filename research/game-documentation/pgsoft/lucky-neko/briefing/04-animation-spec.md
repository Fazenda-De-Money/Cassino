# 04 — Especificação de Animação: Lucky Neko (`pgsoft/lucky-neko`)

## 1. Ciclo de Giro e Cascata (`Collapsing Reels`)
1. **Início do giro**: Pressionar `SPIN` ou `<Space>` no PC; manter `<Space>` pressionado executa giros contínuos até ser solto `[DOCUMENTADO — p. 11]`. `TURBO SPIN` reduz a duração da rolagem no Main Game `[DOCUMENTADO — p. 11]`.
2. **Parada antecipada**: Tocar no botão `SPIN` ou em qualquer ponto da área de jogo durante o giro para imediatamente os rolos `[DOCUMENTADO — p. 11]`.
3. **Avaliação de Ways (`2,025 - 32,400 ways`)**: Combinações adjacentes da esquerda para a direita (cilindro 1 em diante; exemplo `1 x 2 x 3 x 1 = 6` na `p. 10`) recebem destaque luminoso e explodem em partículas e pétalas rosa-douradas `[DOCUMENTADO — pp. 6, 10]`.
4. **Cascata (*Collapse*)**: Símbolos superiores caem para preencher espaços liberados (`cascade down`), incluindo atualização do rolo horizontal superior (`4x1`) até não haver mais combinações `[DOCUMENTADO — pp. 6, 10]`, `[INFERIDO]`.

## 2. Máquina de Estados de Features
| Evento / Feature | Sequência Visual Observada | Origem |
|---|---|---|
| **Wilds-on-the-Way (Estágio 1 -> 2 -> Wild)** | Símbolo `2..4` com moldura prateada (`p. 6`, esq.) participa de ganho -> explode/vira símbolo aleatório com moldura dourada (`p. 6`, centro) -> ao vencer novamente, transforma-se em `Wild` (*Torii* com moedas, `p. 6`, dir.) | `[DOCUMENTADO — pp. 5, 6]` |
| **Cat Symbol Multiplier (Base)** | Quando `1+` símbolo *Cat* (`x2`) aparece nos rolos, o símbolo emite brilho/partícula para o centro da grade, exibindo grande `x2` com halo solar (`p. 7`, centro) e multiplicando o ganho antes do pagamento (`10.00 -> WIN 20.00`) | `[DOCUMENTADO — p. 7]` |
| **Entrada Free Spins** | `4` Scatters = `10` Free Spins (`+2` por Scatter extra); transição para tela `10 FREE SPINS WON` com *Torii* iluminado, *Maneki-neko* central e botão `START` | `[DOCUMENTADO — pp. 3, 8]` |
| **Loop de Free Spins** | Caixa inferior exibe multiplicador acumulado em fogo/ouro (`x12`, `x24`) entre lanternas acesas; cada *Cat* incrementa `+2` sem resetar durante todo o bônus; retrigger sobrepõe `10 FREE SPINS WON` aos rolos (`REMAINING FREE SPIN 30`) | `[DOCUMENTADO — pp. 3, 8]` |
| **Feature Buy** | Toque em `FEATURE BUY` abre modal sobre backdrop escuro (`COST 750.00`); `START` dispara imediatamente o gatilho de Free Spins | `[DOCUMENTADO — p. 9]` |
| **Celebração de Ganhos** | Tiers definidos: `Big Win` (`x20..x35`), `Mega Win` (`x35..x50`), `Super Mega Win` (`x50+`), com raios dourados e tipografia em destaque sobre os rolos | `[DOCUMENTADO — pp. 4, 8]` |

## 3. Parâmetros de Economia Ligados à Animação
- **Frequências de celebração**: `Big Win` `1/228`, `Mega Win` `1/925`, `Super Mega Win` `1/1053` `[DOCUMENTADO — p. 4]`.
- **Hit Rates**: `27.56%` geral (`27.24%` Main Game / `0.32%` Free Spins Feature) `[DOCUMENTADO — p. 4]`.
- **Transição Splash -> Main Game**: `fade-out` da splash screen (`"when the splash screen fades out"`) `[DOCUMENTADO — p. 5]`.

## 4. Lacunas de Especificação Temporal
- **Durações em ms, curvas de easing e FPS**: `[NÃO DOCUMENTADO]` no PDF oficial.
- **Ordem de parada entre colunas (`1..6` + rolo topo `4x1`)**: `[NÃO DOCUMENTADO]` (movimento lateral do rolo topo durante cascata `[INFERIDO]`).
- **Duração exata do modo `TURBO SPIN`**: `[NÃO DOCUMENTADO]` (apenas redução relativa descrita na `p. 11`).
- **Tempo de contagem incremental do `WIN` / `SUPER MEGA WIN`**: `[NÃO DOCUMENTADO]`.
