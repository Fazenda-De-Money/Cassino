# Relatório de Validação Estatística Progressiva (Missões 09B + 09B.1)

> **AVISO OBRIGATÓRIO:** Aprovação em testes estatísticos (qui-quadrado, intervalos de confiança, desvio de distribuição, `CVaR`/`ETL`) **detecta desvios óbvios de implementação, mas NÃO equivale à certificação formal de segurança criptográfica do RNG**. As amostras abaixo não foram selecionadas seletivamente; usam uma única `seed=20260402` determinística fixa (`elapsed_ms = 594 ms`, `total_samples_processed = 44.400.000`). Os indicadores de cauda existem exclusivamente para transparência matemática e validação de risco, sem ajuste individual por jogador.

## 1. Resultados Observados (100k → 1M → 10M Amostras)

| Modelo (`Modo`) | Amostras (`N`) | RTP Teórico | RTP Observado | Z-score | Desvio Padrão Obs. | Mediana | `p95` / `p99` / `p99.9` | `chi2 p-value` | TVD | IC 95% / 99% |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: | ---: | --- |
| `coinflip` (`STANDARD`) | 100.000 | 98.0000% | 97.3944% | -1.954 | 0.9800 | 0.0 | 1.96 / 1.96 / 1.96 | 0.0507 | 0.003090 | OK / OK |
| `coinflip` (`STANDARD`) | 1.000.000 | 98.0000% | 97.9447% | -0.564 | 0.9800 | 0.0 | 1.96 / 1.96 / 1.96 | 0.5728 | 0.000282 | OK / OK |
| `coinflip` (`STANDARD`) | 10.000.000 | 98.0000% | 97.9760% | -0.775 | 0.9800 | 0.0 | 1.96 / 1.96 / 1.96 | 0.4385 | 0.000123 | OK / OK |
| `dice` (`EXACT=6`) | 100.000 | 96.0000% | 96.1920% | +0.283 | 2.1483 | 0.0 | 5.76 / 5.76 / 5.76 | 0.6091 | 0.002250 | OK / OK |
| `dice` (`EXACT=6`) | 1.000.000 | 96.0000% | 96.0146% | +0.068 | 2.1468 | 0.0 | 5.76 / 5.76 / 5.76 | 0.3862 | 0.000798 | OK / OK |
| `dice` (`EXACT=6`) | 10.000.000 | 96.0000% | 95.9288% | -1.048 | 2.1460 | 0.0 | 5.76 / 5.76 / 5.76 | 0.6242 | 0.000253 | OK / OK |
| `roulette_eu` (`STRAIGHT=17`) | 100.000 | 97.2973% | 96.5520% | -0.404 | 5.8161 | 0.0 | 0.0 / 36.0 / 36.0 | 0.6825 | 0.007114 | OK / OK |
| `roulette_eu` (`STRAIGHT=17`) | 1.000.000 | 97.2973% | 97.1928% | -0.179 | 5.8348 | 0.0 | 0.0 / 36.0 / 36.0 | 0.1555 | 0.002617 | OK / OK |
| `roulette_eu` (`STRAIGHT=17`) | 10.000.000 | 97.2973% | 97.1568% | -0.761 | 5.8337 | 0.0 | 0.0 / 36.0 / 36.0 | 0.0405 | 0.000868 | OK / OK |
| `slots_3x1` (`STANDARD`) | 100.000 | 95.8229% | 96.6965% | +0.525 | 5.2907 | 0.0 | 4.0 / 10.0 / 50.0 | 0.9737 | 0.000455 | OK / OK |
| `slots_3x1` (`STANDARD`) | 1.000.000 | 95.8229% | 96.4539% | +1.198 | 5.4249 | 0.0 | 4.0 / 10.0 / 50.0 | 0.5047 | 0.000648 | OK / OK |
| `slots_3x1` (`STANDARD`) | 10.000.000 | 95.8229% | 95.9877% | +0.990 | 5.3347 | 0.0 | 4.0 / 10.0 / 50.0 | 0.1500 | 0.000153 | OK / OK |

## 2. Análise de Caudas (`CVaR` / `ETL`) e CDF em `N = 10.000.000`

| Modelo | `CVaR Top 1%` | `CVaR Top 0.1%` | `ETL >= 40x` | Máx. Observado | Limitações / Observações |
| --- | ---: | ---: | ---: | ---: | --- |
| `coinflip` | `1.9600x` | `1.9600x` | `0.000000` | `1.96x` | Distribuição binária simétrica (`p=0.5`); TVD caiu `25.1x` de `100k` para `10M`. |
| `dice` | `5.7600x` | `5.7600x` | `0.000000` | `5.76x` | No modo `EXACT`, `p=1/6` coloca a cauda superior inteira no prêmio único. |
| `roulette_eu` | `36.0000x` | `36.0000x` | `0.000000` | `36.00x` | No modo `STRAIGHT`, `p=1/37`; `p=0.0405` >= `alpha=0.01` sem viés detectado. |
| `slots_3x1` | `21.9251x` | `86.0650x` | `0.092435` | `800.00x` | Em `100k`, Cochran agrupa `TRIPLE_SEVEN` (`E=3.05 < 5`); em `1M`/`10M` não agrupa (`E>=30.5`). |

## 3. Limitações Metodológicas

1. `sim/` valida modelos matemáticos com `PCG64`, não exercitando `crypto/rand` diretamente (a aderência do runtime Go é validada separadamente via `verify_go_draws_jsonl` e vetores cross-language).
2. A mediana é `0.0` em modos com `hit_frequency <= 50%` (em `coinflip` exatamente `50%` fica no limite entre `0.0` e `1.96`, resultando em mediana amostral `0.0` quando derrotas >= vitórias ou empate inteiro).
3. Testes de qui-quadrado e ICs operam em nível de significância `alpha = 0.01` / `0.05`: falhas falsas ocasionais são estatisticamente esperadas em ~1% a 5% de seeds arbitrárias, sem indicar erro determinístico sem análise complementar.
