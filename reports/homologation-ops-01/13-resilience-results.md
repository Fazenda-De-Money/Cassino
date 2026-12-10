# 13 — Resultados de Resiliência (`8/8` Dependências na Stack Descartável)

Executado via `test-resilience.mjs` (`evidence/resilience-results.json`) isoladamente contra `.cassino-homologation-ops-01-stack`, sem impactar `:4122–4124` ou `:5438`. Todos os `8` serviços foram derrubados de forma controlada, validados em degradação segura e restaurados a `HEALTHY`.

| Dependência | Comportamento Sob Falha | Recuperado | Tempo de Recuperação |
|---|---|---|---|
| **SMTP (`mailpit :18685`)** | Reset retorna `200` anti-enumeração + grava `PASSWORD_RESET_DELIVERY_FAILED` no audit log | Sim (`HEALTHY`) | `258 ms` |
| **AV Scanner (`clamd :18687`)** | Anexo salvo em `SCAN_FAILED` + `QUARANTINED`, download bloqueado `HTTP 423` fail-closed; re-scan pós-volta libera `200` | Sim (`HEALTHY`) | `180 ms` |
| **Redis (`:16680`)** | `/api/v1/admin/analytics/monitoring` reporta `redis=UNAVAILABLE` sem derrubar APIs | Sim (`HEALTHY`) | `159 ms` |
| **Financial Core (`:18680`)** | Monitoramento reporta `financial_core=UNAVAILABLE` e proxies devolvem erro seguro sem stacktrace | Sim (`HEALTHY`) | `252 ms` |
| **PostgreSQL (`:15680`)** | `:18680/readyz` devolve `503` (`postgres=down`) + monitor `UNAVAILABLE`; pool reconecta automaticamente na subida | Sim (`HEALTHY`) | `252 ms` |
| **CMS (`:4223 -> Player`)** | Home `GET /` no Player mantém **`HTTP 200`** utilizando fallback estático (`EMPTY_CMS`) | Sim (`HEALTHY`) | `953 ms` |
| **PAM (`:4223 BFF`)** | BFF `/api/pam/profile` retorna `HTTP 503` controlado sem vazamento de stacktrace/segredos | Sim (`HEALTHY`) | `953 ms` |
| **Analytics (`analytics.db`)** | Permissões restritas temporárias não derrubam `/login` (`200`) nem demais rotas do Backoffice | Sim (`HEALTHY`) | `50 ms` |
