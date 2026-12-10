# Contratos e inventário de endpoints

## Backoffice — administrativos (sessão admin + CSRF + capacidade no servidor)

| Método | Rota | Capacidade |
|---|---|---|
| GET / POST | `/api/v1/admin/content/items` (`?type=`) | content.read / content.draft |
| GET / PUT | `/api/v1/admin/content/items/:id` (item + versões + histórico auditado) | content.read / content.draft |
| POST | `/api/v1/admin/content/items/:id/transition` `{action: submit\|reject\|approve\|publish\|archive, reason}` | draft / review / review / publish / archive |
| POST | `/api/v1/admin/content/items/:id/rollback` `{toVersion, reason}` | content.draft |
| GET | `/api/v1/admin/content/items/:id/diff?from&to` | content.read |
| GET / POST | `/api/v1/admin/content/assets` (multipart: file, role, provenance, licenseRef) | content.read / content.draft |
| GET | `/api/v1/admin/content/assets/:id?w=` (preview autenticado) | content.read |
| GET / DELETE | `/api/v1/admin/content/assets/orphans` | content.read / content.assets.purge |
| GET | `/api/v1/admin/analytics/summary?range=today\|yesterday\|7d\|30d\|custom&from&to` | analytics.read |
| GET | `/api/v1/admin/analytics/monitoring` | analytics.read |
| GET | `/api/v1/admin/reports?report=&range=` | capacidade do relatório |
| GET | `/api/v1/admin/reports/export?report=&range=` (CSV) | reports.export (MFA) + capacidade do relatório; auditado |

## Backoffice — internos (somente Player BFF: `x-corezero-internal-client: player-bff` + segredo)

| Rota | Contrato |
|---|---|
| GET `/api/v1/internal/content/published` | `{contractVersion: 1, generatedAt, etag, nextChange, items[{id,type,version,position,payload}], assets{id: [{width,height}]}}`; ETag/304. Só PUBLISHED, não arquivado, dentro da janela de agendamento. |
| GET `/api/v1/internal/content/assets/:id?w=` | WebP imutável; só assets referenciados pelo snapshot publicado. |
| POST `/api/v1/internal/analytics/events` | `{events: [1..25]}` → 202 `{accepted, duplicates, rejected}`. |

## Player

| Rota | Função |
|---|---|
| `/` (ISR 60 s) | banners publicados antes dos slides atuais; avisos; rodapé |
| `/ajuda` (ISR 60 s) | FAQ publicado ou estático (fallback) |
| GET `/api/cms/asset/:id?w=` | proxy same-origin; ID/largura validados; 404 em qualquer falha |
| POST `/api/internal/cms/revalidate` | só `x-corezero-internal-client: backoffice-cms` + segredo (comparação em tempo constante) |
| POST `/api/telemetry` | só same-origin; ≤16 KB; repassa ao Backoffice; 204 se indisponível |

## Eventos de analytics (schemas estritos, sem propriedades arbitrárias)
Base: `eventId`, `sessionId`, `visitorId?` (uuid), `route` (normalizada para allowlist; resto → `/other`), `device` (mobile/tablet/desktop).
`page_view`, `session_start`, `session_end{durationSec}`, `demo_open{demoRoute ∈ 15 demos}`, `navigation_error{kind}`, `http_error{endpoint (allowlist), status 400–599}`, `performance_sample{metric LCP|CLS|INP|TTFB|FCP, value}`.
Chaves com pass/token/secret/cpf/document/email/card/pix/message/form → `FORBIDDEN_FIELD`; qualquer outra propriedade extra → `SCHEMA_VIOLATION` (objetos `.strict()`). Só a contagem por motivo é gravada. GPC/DNT → nada é enviado.
