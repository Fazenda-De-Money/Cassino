# 08 — Teste de Estabilidade Prolongada (`k6`)

- **Perfil:** `8 VUs` contínuos por `180s` contra endpoints de leitura autorizados em `:4322` e `:4323` (zero operações monetárias).
- **Guardas de segurança:** Abortado por baixa RAM? **`false`**.
- **Métricas HTTP:**
  - Requisições totais: **`8754`** (`48.62 req/s`)
  - Taxa de falha: **`0.000%`**
  - Latência p50 / p95 / p99: **`10.05 ms` / `32.04 ms` / `190.16 ms`**
- **Monitoramento de recursos (amostras de 15s, total `13`):**
  - RSS serviços inicial -> final (pico): `649.2 MB` -> `910.5 MB` (máx `910.5 MB`)
  - File descriptors máximo: `200`
  - Conexões PG `:15690` máximo / locks bloqueantes: `9` / `0`
  - Crescimento logs / `pam.db-wal` / `analytics.db-wal`: `1028 KB` -> `1500 KB` | `4227152` B | `1573872` B
- **Recuperação controlada pós-soak:** Redis `:16690` parado -> monitoring reportou `UNAVAILABLE`; reiniciado -> recuperou para `HEALTHY` (`recovered = true`).
