# 10 — Observabilidade Consolidada (`Métricas, Correlation IDs e Alertas Locais`)

- **Commit:** `5e2999bf`.
- **Implementação:**
  - `apps/backoffice/src/lib/observability/metrics.ts`: métricas in-process por rota HTTP (`p50`/`p95`/`p99`, `2xx`/`4xx`/`5xx`), `resolveCorrelationId` (`x-request-id` / `traceparent` / UUID `corr_*`), `redactLogPayload` (redaciona `password`, `token`, `secret`, `mfa`, `totp`, `cookie`, `authorization`, `email`, `message`, `cpf`), coleta de RSS/heap/CPU/loadavg, contagem de sessões PAM ativas e eventos analytics, avaliação dos `7` serviços e alertas locais (`SERVICE_UNAVAILABLE`, `SERVICE_DEGRADED`, `HIGH_ERROR_RATE`, `HIGH_LATENCY_P95`, `HIGH_MEMORY_RSS`).
  - `apps/backoffice/src/app/api/v1/admin/observability/metrics/route.ts`: protegido por `authorizeCapability(req, "analytics.read")` (exige sessão admin + MFA + RBAC; `cache-control: no-store`), suporta JSON e Prometheus (`?format=prometheus` ou `Accept: text/plain`).
  - `apps/backoffice/src/app/backoffice/reports/page.tsx`: adicionado painel "Observabilidade e alertas locais" exibindo RSS, carga CPU 1m, `p50/p95/p99`, sessões ativas e alertas.

## Verificação e Limites de Ferramentas

- **Testes (`observability-metrics.test.ts` + E2E):** anônimo `401`, player `401/403`, `support` sem `analytics.read` `403`, `admin.one` `200` com `x-correlation-id` ecoado, exposition Prometheus (`corezero_service_up`, `corezero_process_resident_memory_bytes`) e zero vazamento de segredos em `redactLogPayload`.
- **Ferramentas externas:** `otelcol`, `prometheus`, `grafana` e `loki` **não estão instalados** neste host; a instrumentação adotou endpoint Prometheus compatível nativo no Backoffice.
