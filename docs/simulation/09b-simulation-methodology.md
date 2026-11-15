# Metodologia de Simulação Monte Carlo — Simulation Studio (Missão 09B)

## 1. Propósito e Isolamento do Runtime

- O **Simulation Studio** (`sim/simulator/`) audita propriedades matemáticas (RTP, variância, quantis, caudas e aderência) usando gerador determinístico **NumPy `PCG64` + `SeedSequence`** em ambiente totalmente separado do runtime de produção.
- O runtime de produção (`cmd/game-engine-server`) usa exclusivamente `crypto/rand` + `HMAC-SHA256` com rejection sampling exato em 64 bits; o gate `NO_DETRNG` impede qualquer importação de `detrng` no motor operacional.

## 2. Arquitetura Vetorizada e Controle de Recursos

1. **Processamento em lotes (`resolve_chunk_size`):** o espaço solicitado `N` é dividido em blocos limitados simultaneamente por `--chunk-size` e pelo orçamento de memória `--max-mem-mb` (`mem_cap = max(10_000, (max_mem_mb * 1024 * 1024) // 64)`).
2. **Histograma discreto O(tiers) (`payout_values`, `payout_counts`):** em vez de reter `N` floats em memória (80 MiB para 10M rodadas), cada chunk acumula contagens exatas de multiplicadores, permitindo calcular mediana, quantis (`p05..p99_9`), CDF empírica, assimetria, curtose, `CVaR` e `ETL` em `O(tiers)` bytes.
3. **Tabela lookup O(1) para `slots_3x1`:** matriz pré-calculada `6x6x6` (`_SLOT_TIER_LUT`, `_SLOT_PAYOUT_LUT`) evita ramificações Python e processa `10M` de rodadas com 3 sorteios independentes por rodada (`32^3 = 32.768`) em fração de segundo.
4. **Avaliação sobre NumPy + SciPy vs Numba:** com vetorização NumPy + LUT + 2 workers (`ProcessPoolExecutor` limitado ao teto `min(cpu_count, 4)`), a bateria progressiva completa de **44.400.000 amostras** executou em **594 ms** (`seed=20260402`, `max_mem_mb=512`), eliminando a necessidade da dependência `numba`/`llvmlite`.
5. **Paralelismo determinístico (`studio.py`):** cada tarefa `(model_id, mode, rounds)` deriva uma semente fixa `base_seed + m_idx*1000 + md_idx*50 + r_idx`, garantindo resultados numéricos idênticos entre `--workers 1` e `--workers N` (comprovado em `sim/tests/test_studio.py`).

## 3. Execução Progressiva e Exportação

- **Progressão padrão:** `100.000`, `1.000.000` e `10.000.000` amostras por modelo, evitando cargas contínuas pesadas enquanto outros terminais operam.
- **Formatos gerados:**
  - `summary_all.json` e `experiment_report.json` (com `run_metadata`: versões Python/NumPy/SciPy, seed, workers, `max_mem_mb`, `elapsed_ms`, `total_samples_processed`).
  - `summary_all.csv` (resumo tabular com `p95`, `p99`, `cvar_top_1pct`, `cvar_top_0_1pct`, `etl_40x`, `chi2`, `tvd`).
  - `experiment_results.jsonl` (1 registro JSON por execução para streaming/ETL).
  - `verification.json` (manifesto com `sha256` e tamanho de cada artefato gerado).
- **Comando reproduzível:**
  ```bash
  cd sim && uv run python -m simulator.cli \
    --rounds 100000,1000000,10000000 --models all --modes default \
    --seed 20260402 --chunk-size 1000000 --workers 2 --max-mem-mb 512 \
    --experiment-id mission-09b-progressive --skip-charts --out-dir ../reports/stats
  ```
