# Migrations e modelo de armazenamento

Nenhuma migration central foi criada ou alterada. Os módulos criam suas tabelas com `CREATE TABLE IF NOT EXISTS` (aditivo, idempotente, sem `DROP`/`ALTER` destrutivo) na primeira chamada.

## PAM (`pam.db`) — `src/lib/cms/service.ts`, `src/lib/cms/assets.ts`

| Tabela | Conteúdo | Índices / restrições |
|---|---|---|
| `cms_items` | id, type, created_by, created_at, updated_at, archived_at, published_version | PK id; idx (type, archived_at) |
| `cms_versions` | item_id, version, status (CHECK 5 estados), title, description, position, payload_json, checksum SHA-256, schedule_start/end, author_id, updated_by, change_reason, based_on_version, reviewed_by/at, published_by/at | UNIQUE(item_id, version); idx (status, item_id) |
| `cms_assets` | id `cma_<32hex>`, role, provenance, license_ref, original_sha256 (dedup), mime, dimensões, variants_json, had_metadata, uploaded_by, created_at | UNIQUE(original_sha256); idx (uploaded_by, created_at) |
| `audit_logs` (existente) | ações `CMS_*`, `REPORT_EXPORTED` com before/after, justificativa, identidade | cadeia de hash existente (`verifyAuditChain`) |

Arquivos de imagem: `IGC_CMS_ASSET_DIR` ou `<dir do PAM>/cms-assets/<sha256>.webp` (+ variantes `-<w>.webp`), modo 0600, fora de `public/`.

## Analytics (`analytics.db`, WAL) — `src/lib/analytics/store.ts`

| Tabela | Papel |
|---|---|
| `analytics_events` | brutos (idx day, type); PK `event_id` (dedup por `INSERT OR IGNORE`); session/visitor só como HMAC com sal diário |
| `analytics_salts` | sal diário aleatório (descartado em 2 dias → não dá para religar dias) |
| `analytics_dirty_days` | dias a reagregar |
| `analytics_daily_aggregates`, `analytics_page_metrics`, `analytics_error_metrics`, `analytics_performance_metrics` | agregados diários (fuso America/Sao_Paulo) com p50/p75/p95 |
| `analytics_ingest_rejections` | contagem por motivo (NOT_OBJECT, UNKNOWN_TYPE, FORBIDDEN_FIELD, SCHEMA_VIOLATION) — nunca o payload |
| `analytics_service_checks` | amostras de saúde (≤1/min) |
| `analytics_meta` | controle de purga |

Limites: lote 1–25 eventos, corpo ≤32 KB, 1200 lotes/min global; painel ≤90 dias customizados; relatórios ≤500 linhas na tela.
