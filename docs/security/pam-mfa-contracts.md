# Contratos Administrativos PAM / MFA / Step-Up (Terminais 1, 3 e 4)

**Escopo:** Registro formal das fronteiras de autorização entre **Terminal 4** (Payment Simulator / Risk Engine / Admin API em `127.0.0.1:8082`), **Terminal 3** (PAM / Backoffice em `127.0.0.1:3000`) e **Terminal 1** (Financial Core em `127.0.0.1:8080`).

---

## 1. Contratos no Módulo de Pagamentos (Terminal 4)

1. **Autenticação & Segregação de Papéis (`src/routes/guards.ts`):**
   - Rotas de jogador (`/api/v1/payments/intents`, `/cancel`, `/api/v1/risk/disputes`, `/api/v1/rounds`) exigem sessão válida (`Bearer`), verificando titularidade (`op.userId === ctx.user.id` em GET/cancel e ownership de alerta em `openDispute`).
   - Frontend **nunca** confirma operações (`POST /api/v1/payments/intents/:id/confirm-client` retorna `403 CLIENT_CONFIRMATION_FORBIDDEN` + `RiskEvent`).
2. **Step-Up Administrativo Obrigatório (`requireAdminStepUp` em `src/security/stepup.ts`):**
   - Todas as rotas `/api/v1/risk/*` operacionais (exceto `POST /disputes` do próprio usuário) e todas as rotas `/api/v1/admin/*` exigem cumulativamente:
     1. Papel `admin` (ou `analyst` onde permitido em `/risk/*`);
     2. Cabeçalho criptográfico `X-Admin-StepUp` assinado com `admin_stepup` secret (`kid`, `ts`, `sig` via `timingSafeEqual` + janela anti-replay).
   - Ausência ou falha de step-up bloqueia com `403` e registra `RiskEvent(SUSPICIOUS_ADMIN_ACCESS)`.

---

## 2. Dependências com o PAM / Backoffice (Terminal 3)

- Conforme registrado na auditoria independente (`AUD-012`), o Terminal 3 endureceu `authorizeRequest` em `apps/backoffice/src/lib/security/guard.ts:219-230` para bloquear contas com `mfa_enabled !== 1` (`403 MFA_ENROLLMENT_REQUIRED`) e exigir `session.mfa_verified === 1` (`403 MFA_STEP_UP_REQUIRED`) quando `requireMfaStepUp: true` ou `admin_require_mfa` estiver ativo.
- **Dependência mantida pelo Terminal 4:** ações humanas disparadas pelo Backoffice rumo ao Payment Simulator (reconciliação manual, replay de DLQ, rotação de chaves, backup) devem ser mediadas exclusivamente por sessões verificadas com MFA (`aal2` / `admin_require_mfa`) no PAM e autenticadas na fronteira do T4 com `X-Admin-StepUp` + papel `admin`. Nenhuma checagem foi relaxada para integração.

---

## 3. Dependências com o Financial Core (Terminal 1)

- Rotas administrativas do Financial Core (`POST /v1/grants`, `POST /v1/transactions/{id}/reverse`, `GET /v1/reconciliations`) exigem `AdminAPIKey` ou JWT HS256 estrito (`iss: "core-zero-pam"`, `aud: "core-zero-financial-core"` em `internal/auth/token.go`).
- O adaptador do Terminal 4 (`HttpFinancialCoreAdapter`) segrega `clientApiKey` (consultas e criação de carteira) de `adminApiKey` (grants/reversões/reconciliações), jamais expondo essas chaves ao frontend nem em logs redigidos.
