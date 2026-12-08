# Documentação de Probabilidades e Modelos Matemáticos — CORE_ZERO

> **Escopo experimental:** Todos os modelos utilizam créditos virtuais (`FCRED`, 1.00 crédito = 100 minor units) sem valor financeiro real. Todos são versionados, imutáveis após congelamento do `Registry` (RTS 7D) e livres de adaptação por histórico ou perfil do jogador (RTS 7A/7C).

---

## 1. Resumo Comparativo dos Modelos (`v1.0.0`)

| ID | Versão | Espaço Amostral | Modo Padrão | RTP Teórico | House Edge | Variância $\text{Var}(R)$ | Desvio Padrão $\sigma$ | Hit Freq. | $N$ p/ IC95% $\pm 0.5\%$ | `SpecDigest` (SHA-256) |
| --- | --- | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `coinflip` | `v1.0.0` | 2 | `STANDARD` | `98.0000%` | `2.0000%` | `0.9604` | `0.9800` | `50.0000%` | 147,572 | `19d804a1d37372ac032146c6c1392833ea079db889cfb14173f00b9e78ae01e8` |
| `dice` | `v1.0.0` | 6 | `EXACT` | `96.0000%` | `4.0000%` | `4.6080` | `2.1466` | `16.6667%` | 708,042 | `b891f4020cc8b057ae0a5de42c1d894b633733db8e4162c2a33a5f0b9c922626` |
| `roulette_eu` | `v1.0.0` | 37 | `STRAIGHT` | `97.2973%` | `2.7027%` | `34.0804` | `5.8378` | `2.7027%` | 5,236,645 | `6c78a05cff7d36a7104742beaf7c3e4b7d952c53c75ded1dc84ecc5dbd972779` |
| `slots_3x1` | `v1.0.0` | 32,768 | `STANDARD` | `95.8229%` | `4.1771%` | `27.7349` | `5.2664` | `38.1561%` | 4,261,622 | `7347f4ac808c659794791d41241f99b089208732b0a7d730caea3a273fb29062` |
| `crash` | `v1.0.0` | 10,000 | `CASHOUT` a $2.00\times$ ¹ | `96.0000%` | `4.0000%` | `0.9984` | `0.9992` | `48.0000%` | 153,413 | `447528b977a475a663371dc7431825559030430069233e06e119b8a4fdd7627c` |

> Fórmula do tamanho amostral mínimo para margem $\varepsilon = 0.005$ com 95% de confiança ($z = 1.959964$): $N \ge \lceil (z \cdot \sigma / \varepsilon)^2 \rceil$.
>
> ¹ No `crash` o jogador escolhe o cash-out; a linha usa o alvo de referência $2.00\times$. Qualquer alvo retorna no máximo 96% (ver 2.5).

---

## 2. Especificação Matemática por Modelo

### 2.1 `coinflip` (`v1.0.0`)
- **Sorteio:** 1 inteiro uniforme $X \in \{0, 1\}$ (`0 = CARA`, `1 = COROA`).
- **Parâmetro permitido:** `choice` $\in \{\text{"CARA"}, \text{"COROA"}\}$.
- **Paytable:** acerto paga $1.96\times$ (`196/100`), erro paga $0\times$.
- **Derivação:**
  - $E[R] = 0.5 \times 1.96 = 0.98$
  - $E[R^2] = 0.5 \times 1.96^2 = 1.9208$
  - $\text{Var}(R) = 1.9208 - 0.98^2 = 0.9604$ ($\sigma = 0.98$)

### 2.2 `dice` (`v1.0.0`)
- **Sorteio:** 1 inteiro uniforme $X \in \{0,\dots,5\}$, face $D = X + 1 \in \{1..6\}$.
- **Modos e Paytable (todos com RTP exato = `96.0000%`, House Edge = `4.0000%`):**

| Modo | Condição | Probabilidade | Multiplicador | Variância | Desvio Padrão |
| --- | --- | ---: | ---: | ---: | ---: |
| `EXACT` | $D = \text{target}$ | $1/6$ | $5.76\times$ (`576/100`) | `4.6080` | `2.1466` |
| `HIGH` | $D \ge 4$ | $1/2$ | $1.92\times$ (`192/100`) | `0.9216` | `0.9600` |
| `LOW` | $D \le 3$ | $1/2$ | $1.92\times$ (`192/100`) | `0.9216` | `0.9600` |
| `OVER_4` | $D \ge 5$ | $1/3$ | $2.88\times$ (`288/100`) | `1.8432` | `1.3576` |

### 2.3 `roulette_eu` (`v1.0.0`)
- **Sorteio:** 1 inteiro uniforme $P \in \{0..36\}$ (roleta europeia single-zero, 18 `RED`, 18 `BLACK`, 1 `GREEN` = `0`).
- **Modos e Paytable (todos com RTP exato = $36/37 \approx 97.2973\%$, House Edge = $1/37 \approx 2.7027\%$):**

| Modo | Condição | Probabilidade | Multiplicador | Variância | Desvio Padrão |
| --- | --- | ---: | ---: | ---: | ---: |
| `STRAIGHT` | $P = \text{number}$ | $1/37$ | $36.00\times$ | `34.080351` | `5.837838` |
| `RED` / `BLACK` / `EVEN` / `ODD` | Conjunto de 18 casas (0 perde) | $18/37$ | $2.00\times$ | `0.999270` | `0.999635` |
| `DOZEN_1` / `DOZEN_2` / `DOZEN_3` | Faixas 1..12, 13..24, 25..36 | $12/37$ | $3.00\times$ | `1.972243` | `1.404365` |

### 2.4 `slots_3x1` (`v1.0.0`)
- **Mecânica:** 3 rolos virtuais independentes de **32 paradas** cada ($32^3 = 32.768$ combinações equiprováveis).
- **Composição de cada rolo (32 paradas):** `SEVEN` (1), `DIAMOND` (2), `BELL` (3), `BAR` (5), `LEMON` (8), `CHERRY` (13).
- **Tira fixa ordenada (índices 0..31):**
  `CHERRY, LEMON, CHERRY, BAR, CHERRY, BELL, LEMON, CHERRY, DIAMOND, CHERRY, LEMON, BAR, CHERRY, LEMON, CHERRY, SEVEN, CHERRY, BAR, LEMON, CHERRY, BELL, LEMON, CHERRY, BAR, DIAMOND, CHERRY, LEMON, CHERRY, BELL, BAR, LEMON, CHERRY`.
- **Paytable (mutuamente exclusiva):**

| Regra | Combinações ($/32.768$) | Probabilidade | Multiplicador | Contribuição RTP |
| --- | ---: | ---: | ---: | ---: |
| `TRIPLE_SEVEN` | 1 | `0.003052%` | $800.00\times$ | `2.4414%` |
| `TRIPLE_DIAMOND` | 8 | `0.024414%` | $100.00\times$ | `2.4414%` |
| `TRIPLE_BELL` | 27 | `0.082397%` | $50.00\times$ | `4.1199%` |
| `TRIPLE_BAR` | 125 | `0.381470%` | $20.00\times$ | `7.6294%` |
| `TRIPLE_LEMON` | 512 | `1.562500%` | $10.00\times$ | `15.6250%` |
| `TRIPLE_CHERRY` | 2,197 | `6.704712%` | $4.00\times$ | `26.8188%` |
| `DOUBLE_CHERRY` | 9,633 | `29.397583%` | $1.25\times$ | `36.7470%` |
| `NO_WIN` | 20,265 | `61.843872%` | $0.00\times$ | `0.0000%` |
| **Total** | **32,768** | **100.0000%** | — | **`95.8229%`** |


### 2.5 `crash` (`v1.0.0`) — Aviador Esmeralda
- **Sorteio:** 1 inteiro uniforme $X \in \{0,\dots,9999\}$. Ponto de queda em centésimos: $C = \max(100, \lfloor 960000/(X+1) \rfloor)$, a mesma distribuição do `limbo`.
- **Decisão diferida:** o jogador escolhe o cash-out $T$ (centésimos) durante o voo, manualmente, ou na decolagem, como alvo automático. O motor decide pelo próprio relógio, na curva pública `exp_v1` ($D(ms) = \lfloor 100 \cdot e^{0.00012 \cdot ms} \rfloor$).
- **Paytable:** paga $T/100\times$ se $101 \le T \le C$; caso contrário paga $0\times$.
- **Derivação:**
  - $P(C \ge T) = \lfloor 960000/T \rfloor / 10000$ para $101 \le T \le 960000$
  - $E[R](T) = \lfloor 960000/T \rfloor \cdot T / 10^6 \le 0.96$ para qualquer estratégia (ex.: `95.9904%` em $1.01\times$, `96.0000%` em $2\times$, $10\times$ e $100\times$, `90.0000%` em $1000\times$)
  - Referência $2.00\times$: $E[R] = 0.48 \times 2 = 0.96$, $E[R^2] = 0.48 \times 4 = 1.92$, $\text{Var}(R) = 0.9984$ ($\sigma = 0.9992$)
- **Extremos:** `4.96%` dos voos caem antes de $1.01\times$ (496 dos 10.000 estados); teto de $9600\times$ ($X = 0$).
- **Verificação:** `internal/model/crash_test.go` percorre os 10.000 estados. Contrato e operação em [`docs/integration/aviador-esmeralda.md`](./integration/aviador-esmeralda.md).
---

## 3. Resultados Observados (Simulação Monte Carlo 10M + Validação Go CSPRNG 100k)

- **Simulação Python (`PCG64`, 10.000.000 rodadas/modelo):**
  - `coinflip`: RTP obs `97.9760%` ($z=-0.77$, $\chi^2 \; p=0.4385$, dentro do IC 95%)
  - `dice`: RTP obs `95.9439%` ($z=-0.83$, $\chi^2 \; p=0.3619$, dentro do IC 95%)
  - `roulette_eu`: RTP obs `97.4794%` ($z=+0.99$, $\chi^2 \; p=0.8520$, dentro do IC 95%)
  - `slots_3x1`: RTP obs `95.8407%` ($z=+0.11$, $\chi^2 \; p=0.2958$, dentro do IC 95%)
- **Motor Go real (`crypto/rand` + `HMAC-SHA256`, 100.000 rodadas/modelo):**
  - `coinflip`: RTP obs `98.2293%` ($z=+0.74$, $\chi^2 \; p=0.4593$)
  - `dice`: RTP obs `96.1344%` ($z=+0.20$, $\chi^2 \; p=0.5461$)
  - `roulette_eu`: RTP obs `97.2000%` ($z=-0.05$, $\chi^2 \; p=0.1114$)
  - `slots_3x1`: RTP obs `95.0597%` ($z=-0.46$, $\chi^2 \; p=0.5024$)

Relatórios completos e gráficos em `reports/stats/summary_all.csv`, `reports/stats/summary_all.json`, `reports/stats/go_engine_validation.json` e `reports/stats/charts/*.png`.
