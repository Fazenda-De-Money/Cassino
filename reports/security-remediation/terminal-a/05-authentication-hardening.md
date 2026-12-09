# 05 — Endurecimento de Autenticação, Sessões e Precedência (Onda 0E)

- **Commits:** `47c2aea5`, `aab6b5fc`, `06c82c3e`, `7541814b`.
- **Achados:** `AUDIT-A-HIGH-001`, `AUDIT-A-HIGH-002`, `AUDIT-A-HIGH-005`, `AUDIT-A-HIGH-006`, `AUDIT-A-HIGH-011`, `AUDIT-A-MED-002` (todos `FIXED_VERIFIED`).

## 1. Rotas Protegidas no `apps/player` (`47c2aea5`)

- Criado helper central `requirePlayerGameAccess(req)` em `apps/player/src/lib/server/auth-session.ts` combinando validação estrita de `Origin`/same-origin (`verifyBrowserSameOrigin`) + sessão autenticada validada no PAM (`requireAuthenticatedPlayer`).
- Aplicado em todas as rotas de jogo, simulação e laboratório:
  - `/api/play/arcade`, `/api/play/round`
  - `/api/stake-rgs/[game]/[...endpoint]` (vinculando `ownerScope` a `access.actor.id` em `stake-rgs-engine.ts` contra IDOR)
  - `/api/simulations`, `/api/simulations/[id]`, `/api/simulations/[id]/export`
  - `/api/poc-13d1/{session,demo-round}`, `/api/game-lab-13d2/{catalog,session,demo-round}`
- Validação negativa (`apps/player/tests/unit/security-player-routes-auth.test.ts` + live HTTP `:13102`): `403 CSRF_ORIGIN_MISMATCH` sem `Origin`/origem cruzada e `401 AUTH_REQUIRED` / `503 PAM_UNAVAILABLE` fail-closed sem sessão válida.

## 2. Hardening no Backoffice / PAM (`aab6b5fc`, `7541814b`)

- **Política de senhas (`AUDIT-A-HIGH-006`):** `validatePasswordStrength` (`argon2.ts`) e schemas Zod de cadastro, reset e troca de senha passaram para mínimo `12` caracteres, exigência de minúscula, maiúscula, número **e** símbolo especial, além de blocklist ampliada.
- **Reset de senha sem token em claro (`AUDIT-A-HIGH-005`):** `password-reset-service.ts` grava apenas `'redacted:' + tokenHash.slice(0, 12)` na tabela `simulated_email_outbox`; `consumeLastResetTokenForTest` só opera com `NODE_ENV === "test"`.
- **Seed & TOTP (`AUDIT-A-HIGH-005`):** `lab-totp-seed.ts` exige `IGC_LAB_TOTP_SEED` fora de teste; `db/seed.ts` falha fechado em `production` salvo flag explícita `IGC_ALLOW_SYNTHETIC_SEED=true`.
- **JWT `nbf` (`AUDIT-A-MED-002`):** `jwt.ts` emite `nbf` e rejeita tokens cujo `nbf > now + 30s` (`security-auth-hardening.test.ts`).

## 3. Precedência de Autenticação no Financial Core (`06c82c3e`)

- `services/financial-core/internal/api/server.go:185`: requisições enviando simultaneamente `X-API-Key` e `Authorization: Bearer` são rejeitadas fail-closed (`HTTP 401`) com teste negativo em `hardened_auth_integration_test.go`.
