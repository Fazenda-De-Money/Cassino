# Hardening de MFA Administrativo e Higienização de Credenciais — 07A

Data: 2026-12-03
Escopo: `PR-T03-013` (`guard.ts`, `maker-checker-service.ts`, 6 rotas administrativas críticas, `login/page.tsx`, `README.md`)

## 1. Mudanças Implementadas

1. **Política global `admin_require_mfa` fail-closed (`src/lib/security/guard.ts`):**
   - Qualquer ausência ou valor inválido (diferente de `"true"`/`"false"`) em `env_settings.admin_require_mfa` dispara alerta `CRITICAL` (`CORRUPTED_SECURITY_SETTING`) e bloqueia rotas admin sem MFA verificado com HTTP `403 ADMIN_MFA_REQUIRED`.
   - `IGC_ENFORCE_ADMIN_MFA=true` força exigência global independentemente do banco e bloqueia alterações via `maker-checker-service.ts` (`403 SECURITY_POLICY_IMMUTABLE`).
2. **Step-up MFA obrigatório (`requireMfaStepUp: true`) nas 6 rotas críticas:**
   - `POST /api/v1/admin/approvals/[id]/approve` e `/reject`
   - `PATCH /api/v1/admin/permissions` e `/api/v1/admin/settings`
   - `PATCH /api/v1/admin/users/[id]` e `DELETE /api/v1/admin/sessions/[id]`
   - Contas com `mfa_enabled = 0` são bloqueadas com `403 MFA_ENROLLMENT_REQUIRED` mesmo quando `admin_require_mfa = 'false'`; sessões sem TOTP verificado recebem `403 MFA_STEP_UP_REQUIRED`.
3. **Higienização de credenciais sintéticas:**
   - Removida a exibição e preenchimento automático da senha literal de laboratório em `src/app/login/page.tsx` e `apps/backoffice/README.md`, referenciando exclusivamente `IGC_LAB_DEFAULT_PASSWORD`.

## 2. Cobertura de Regressão

- `tests/integration/mfa-hardening-regressions.test.ts` (`2/2` testes): valida todas as 6 rotas críticas, ativação TOTP RFC 6238 real, política corrompida/ausente fail-closed e trava `IGC_ENFORCE_ADMIN_MFA=true`.
- `tests/e2e/backoffice.spec.ts`: valida bloqueio sem MFA e aprovação Maker-Checker após enrolamento TOTP real no navegador.
