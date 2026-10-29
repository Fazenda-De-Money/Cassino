# Observabilidade Local (`Prometheus`, `OpenTelemetry` & Métricas 09D)

1. **Avaliação no host (`127.0.0.1`):**
   - **Porta `127.0.0.1:9090` (Prometheus):** verificado como livre/não configurado (`NOT_CONFIGURED`; binário `prometheus` e `otelcol` ausentes neste host).
   - **Grafana (`AGPL-3.0-only`):** dispensado deliberadamente; substituído pelo **Local Release Dashboard** (`reports/release/dashboard.html` e endpoint local read-only `127.0.0.1:8095`) sem daemon pesado adicional nem dependências externas.
2. **Coleta Implementada (`tools/local-control-plane/monitoring/observability.ts`):**
   - Coleta em tempo real exclusivamente a partir de sondas TCP/HTTP e `/proc`/`ps` do host (`latência`, `probeErrorRate`, `cpuPercent`, `rssMiB`, `ready`, `available`, `queuePending`, `queueOpenDlq`, `expiredLeases`, `totalReclaimed`, `reconciliationAvailable` e `version`).
   - Emite JSON estruturado OTel-compatível (`otelScope: core-zero.local-control-plane/0.9d`) e formato Prometheus OpenMetrics `0.0.4` (`renderPrometheusMetricsText`).
   - **Garantia de privacidade:** nenhuma métrica expõe valores individuais de saldo, carteiras de usuários, segredos ou tokens.
3. **Consumo de Recursos:** coleta on-demand ou via scrape HTTP leve (< 50ms por coleta, 0 processos extras residentes obrigatórios).
