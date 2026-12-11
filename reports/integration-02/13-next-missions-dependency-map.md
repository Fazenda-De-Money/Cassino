# 13 — Mapa de dependências das próximas missões (CMS, Analytics, Suporte)

- **Fonte:** especificações de B (`reports/functional-03/11`, `12`, `13`).
- **Escopo:** nenhuma linha desses módulos foi implementada nesta missão.
- **Bloqueios mantidos:**
  - campanhas financeiras;
  - indicações condicionadas a depósito;
  - qualquer mecânica de bônus.

## Contratos compartilhados (pontos de colisão)
| Arquivo / contrato | CMS | Analytics | Suporte | Regra de coordenação |
|---|---|---|---|---|
| `apps/backoffice/src/lib/types.ts` (`PERMISSIONS`, `ApprovalActionType`) | `admin:content:*`, ação de publicação | — | `admin:support:read`, `admin:support:reply` | um único PR de contrato de permissões antes dos módulos |
| `src/lib/security/rbac.ts` (`DEFAULT_ROLE_PERMISSIONS`, `staticPermissionCeiling`) | grants editor/checker | `admin:reports:read` (nova) | grants operador | o teto estático precisa cobrir as novas permissões |
| `src/db/bootstrap.ts` (`SECURITY_BASELINE_VERSION`) | v2 | v2/v3 | v2/v3 | **o bootstrap v1 roda uma vez**: permissões novas exigem um passo versionado que insere só os grants novos (sem reaplicar o conjunto inteiro). Reservar números de versão por missão |
| `src/db/schema.ts` | 4 tabelas `cms_*` | contadores agregados | 3 tabelas `support_*` | migrações aditivas, sem alterar tabelas existentes |
| `src/lib/services/maker-checker-service.ts` | `CONTENT_PUBLISH` + rollback | — | — | exclusivo do CMS |
| `src/lib/security/audit.ts` | `cms_audit_log` ou reaproveitar `audit_logs` | — | trilha de acesso a tickets | preferir `audit_logs` encadeado existente |
| `apps/player/next.config.ts` (CSP / `connect-src`) | mídia servida | `POST /api/telemetry/vitals` | anexos | alteração de CSP revisada pelo Terminal A |
| Privacidade `/account/privacy` (`analytics_opt_in`) | — | consentimento obrigatório | — | exclusivo de Analytics |
| Dependência nova `sharp` (lockfile pnpm/npm) | sim | — | sim (re-encode de anexos) | uma única adição de dependência; SBOM e scan regenerados |

## Arquivos exclusivos previstos
| Módulo | Exclusivos | Migrações | Permissões | Testes mínimos | Riscos |
|---|---|---|---|---|---|
| CMS | `app/backoffice/content/**`, `app/api/v1/admin/content/**`, serviço de mídia | `cms_blocks`, `cms_block_versions`, `cms_media_assets`, `cms_audit_log` | `admin:content:read/draft/publish` | XSS, filtro regulatório, maker ≠ checker + MFA, rollback atômico, E2E publicação → Home sem cache velho | upload (magic bytes, EXIF, AV), conteúdo promocional proibido, cache SSR |
| Analytics | `app/backoffice/reports/**`, `app/api/telemetry/vitals` (Player), agregador | contadores hora/dia com retenção de 90/365 dias | `admin:reports:read` | supressão k<5, sem `user_id`/cookies, opt-in, retenção | reidentificação, confundir indicador sintético com estatística real |
| Suporte | `app/account/support/**` (Player), `app/backoffice/support/**`, `api/v1/pam/support/**` | `support_tickets`, `support_messages`, `support_attachments` | `admin:support:read/reply` (+ `pam:self:*`) | BOLA/IDOR, XSS, rate limit de 5/h, RBAC, auditoria, mascaramento | PII em mensagens, anexos, SLA sem dono |

## Ordem recomendada
1. **PR de contrato:** permissões, teto e passo de bootstrap v2, sem UI.
2. CMS e Suporte em paralelo. Os arquivos não se sobrepõem fora do contrato; a dependência `sharp` é coordenada.
3. Analytics por último, porque depende de CSP e de consentimento.
