# 07 — Revisão dos Endpoints Residuais (`/api/verify` e `/api/services/health`)

Ambos pertencem a `AUDIT-A-HIGH-001` (`PARTIALLY_FIXED`). Permanecem isolados em loopback nesta etapa sem introduzir novos endpoints públicos.

## 1. `GET /api/services/health` (`apps/player/src/app/api/services/health/route.ts`)

| Dimensão | Situação Atual |
| --- | --- |
| Necessidade de exposição | Alta em homologação local: consumido antes mesmo do login por `PlayerShell.tsx:35`, `ServicesHealthPanel.tsx:23` e E2E (`hardened-readonly-integration-08c1.spec.ts:55`). |
| Autenticação | **Nenhuma** (público no app Player). |
| Dados retornados | `LocalServiceStatusItem[]` (`services-health.ts:5-190`): `id`, `label`, `endpoint` (**URL/porta interna explícita**), `status`, `latencyMs`, `detail` (`Endpoint respondeu HTTP ...`) e `checkedAt`. |
| Exposição indevida | Em loopback local é diagnóstico esperado; **fora de localhost** expõe topologia interna e latências dos 6 serviços (PAM, FC, Game Engine, Sim Report, Payments). |
| Recomendação `INTEGRATION-01` | Em homologação local, manter leitura por `PlayerShell`; **em qualquer deploy não-loopback**, exigir sessão autenticada **ou** omitir os campos `endpoint`, `detail` técnico e portas, expondo apenas `{ id, status }` agregados e protegendo contra enumeração de infra. |

## 2. `POST /api/verify` (`apps/player/src/app/api/verify/route.ts`)

| Dimensão | Situação Atual |
| --- | --- |
| Necessidade de exposição | Média: verificador matemático independente consumido por `MathVerificationPanel.tsx:94` (via `playerFetch`) e `hardened-readonly-integration-08c1.spec.ts:94`. |
| Autenticação / CSRF | Exige `verifyBrowserSameOrigin(req)` (`403 CSRF_ORIGIN_MISMATCH`), valida payload via `IndependentVerificationRequestSchema` (Zod) e delega ao `sim-report-client` somente leitura; **não exige sessão nem `x-csrf-token` server-side** (embora `playerFetch` envie `x-csrf-token`). |
| Dados retornados | `{ dataOrigin, studioDataSource, report }` do `sim-report-server` (`X-Core-Zero-Data-Source`), sem leitura de carteira ou dados pessoais. |
| Dependências | `SIM_REPORT_BASE_URL` (permitido via loopback ou `PLAYER_ALLOWED_INTERNAL_HOSTS`). |
| Recomendação `INTEGRATION-01` | Manter stateless e somente leitura; adicionar `hasValidDoubleSubmitCsrf` apenas se usuários pré-login não usarem o verificador **ou** aplicar rate limiting de borda antes de exposição staging/externa. Testar com Origin inválido (`403`), payload inválido (`400`) e `sim-report` offline (`503`). |
