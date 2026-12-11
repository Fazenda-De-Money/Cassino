# Contrato de Integração de Segurança — SECURITY-03 (Terminais B e C)

- **Escopo:** CMS (Terminal C), Analytics (Terminal C), Suporte, Preferências e Notificações (Terminal B).
- **Registro central:** `SECURITY_BASELINE_VERSION = 2` (111 grants v1 preservados + 31 grants incrementais = 142 grants em 39 permissões). Upgrades `v1 -> v2` inserem apenas o delta v2 via `INSERT OR IGNORE`, preservando revogações via maker-checker.
- **Invariante de propriedade:** Terminais B e C consomem este contrato via `authorizeRequest()` sem editar `rbac.ts`, `bootstrap.ts`, `guard.ts` ou `approval_requests`.

## 1. Identidades Autorizadas e Escopo de Sessão
1. **Preferências e Notificações (Jogador):** contexto exclusivo `PLAYER` via BFF (`x-corezero-internal-client: player-bff` + `x-corezero-internal-auth` via `PAM_INTERNAL_BFF_SECRET`), cookie `cz_player_access` + `cz_player_csrf`, validação obrigatória de posse (`resourceOwnerId: actor.id` contra `BOLA/IDOR`). Permissões: `pam:preferences:write` (e retrocompatibilidade `pam:self:write`) e `pam:notifications:read` (`pam:self:read`).
2. **CMS, Analytics e Suporte Admin:** contexto exclusivo `ADMIN` (`admin.localhost`), cookie `cz_admin_access` + `cz_admin_csrf`, **MFA ativo e verificado obrigatório** (`ADMIN_MFA_REQUIRED`, fail-closed). Contas `PLAYER` recebem `403`.
3. **Privilégio mínimo:**
   - `SUPPORT`: `admin:support:read`, `admin:support:reply` (sem `assign`/`close`/`content:*`/`analytics:*`).
   - `FINANCIAL_ANALYST`: `admin:analytics:read`.
   - `SECURITY_ANALYST`: `admin:analytics:read`, `admin:support:read`.
   - `COMPLIANCE`: `admin:content:read`, `admin:content:publish`, `admin:analytics:read`, `admin:support:read`, `admin:support:close` (`admin:analytics:export` requer aprovação maker-checker).
   - `ADMIN`: `admin:content:*`, `admin:analytics:read`, `admin:support:*` (não recebe `admin:analytics:export` por padrão).
   - `SUPER_ADMIN`: todas as 10 novas permissões `admin:*`.

## 2. Validação Server-Side, Auditoria e CSRF/Origin
- Todo payload JSON deve usar `parseJsonBody(req, Schema)` com `zod` `.strict()` e sanitização `assertSafeText()`.
- Todo método mutável (`POST`/`PATCH`/`PUT`/`DELETE`) exige validação CSRF (`x-csrf-token` === cookie CSRF da sessão) + `verifySameOriginHeaders` (`Origin` / `Sec-Fetch-Site` == `same-origin`/`none`, sem bypass via referer spoofing).
- Toda criação, publicação, arquivamento, atribuição, resposta, fechamento ou exportação deve chamar `logAuditEvent(db, ...)` dentro de `runInTransaction(db, ...)` sem gravar tokens, senhas ou segredos TOTP.
- Endpoints de escrita que alteram dados do próprio usuário ou preferências retornam `401` sem sessão e `403` sem CSRF ou permissão.

## 3. Estratégia de Migrations, Retenção, PII e CSP
- **Migrations aditivas por módulo:** novas tabelas devem usar prefixo modular (`cms_*`, `analytics_*`, `support_*`, `notifications_*`) com `CREATE TABLE IF NOT EXISTS`, sem `DROP`/`ALTER` destrutivo em `users`, `sessions`, `audit_logs`, `role_permissions` ou `approval_requests`. Hooks `CONTENT_PUBLISH` e `CONTENT_ROLLBACK` para `approval_requests` ficam reservados para integração pós-entrega das tabelas de CMS.
- **Minimização de PII:** listagens admin sem `admin:users:read_pii` recebem apenas `id`, `synthetic_handle` e `display_name` (e-mail mascarado server-side quando exibido). Exports de Analytics não podem incluir `password_hash`, `mfa_secret_enc`, e-mails em claro sem `admin:analytics:export` + justificativa auditada.
- **Retenção:** preferências e notificações operacionais seguem janela de expurgo/anonimização; tickets fechados de suporte e publicações CMS auditadas preservam trilha mínima sem PII direto quando anonimizados.
- **CSP e Headers:** Backoffice adota `Content-Security-Policy` com nonce por requisição em `script-src 'self' 'nonce-...'`. Novos scripts inline sem nonce serão bloqueados pelo navegador; mídia CMS e Web Vitals devem usar `connect-src 'self'` e `img-src 'self' data:` (evitar CDNs de terceiros não aprovados).
