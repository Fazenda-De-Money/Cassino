# 09 — Analytics e Relatórios (`ANALYTICS_UX_STATUS = VERIFIED_LOCAL`)

- **Arquivos atualizados:** [Charts.tsx](../../apps/backoffice/src/components/analytics/Charts.tsx), [ReportsPanel.tsx](../../apps/backoffice/src/components/analytics/ReportsPanel.tsx) e [reports/page.tsx](../../apps/backoffice/src/app/backoffice/reports/page.tsx).
- **Melhorias implementadas:**
  - **Distinção semântica explícita:** `0` numérico (`tabular-nums`), `"Sem dados no período"`, `"Indisponível"` e `"Suprimido por privacidade (< 5 sessões)"`.
  - **Gráficos e acessibilidade:** `DailySeries` recebeu `<title>` por barra, navegação por teclado (`tabIndex={0}`), leitura ao vivo (`aria-live="polite"`) e legenda alinhada aos tokens (`var(--primary)` / `var(--accent-gold)`), removendo texto fixo `"(cinza)"`.
  - **Tabela de relatórios:** skeletons durante carregamento, cabeçalhos conhecidos mapeados para PT-BR (`Sessões`, `Visualizações`, `Disponibilidade (%)`, etc.) e remoção dos termos crus `LOCAL_TELEMETRY`, `NO_DATA` e `< k` da tela (`/backoffice/reports`).
