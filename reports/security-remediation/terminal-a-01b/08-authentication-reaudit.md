# 08 — Reauditoria de Autenticação, Autorização e Sessões

- **Status por domínio:**
  - `AUTHENTICATION_STATUS`: `PARTIALLY_FIXED` (`HIGH-005` e `MED-002` `FIXED_VERIFIED`; `HIGH-006` parcial pela discrepância 6 vs 12 chars no frontend Player não-TB/TB; `HIGH-001` parcial pelas 3 telas do Terminal B + `/api/verify`).
  - `WALLET_AUTHORIZATION_STATUS`: `FIXED_VERIFIED` (`CRIT-006`, `HIGH-002` reforçado em `00865dcc`).

## 1. Endurecimentos Implementados em `01B` (`c7207430`, `00865dcc`)

1. **Double-submit CSRF + `Sec-Fetch-Site`:**
   - `apps/backoffice/src/lib/security/csrf.ts:144` e `apps/player/src/lib/server/pam-proxy.ts`: mutações rejeitam `Sec-Fetch-Site` fora de `{"same-origin", "none"}` com HTTP `403`.
   - `requirePlayerGameAccess(..., { mutating: true })` (`auth-session.ts:85-102`) exige `verifyBrowserSameOrigin(req)` **e** `hasValidDoubleSubmitCsrf(req)` (`x-csrf-token` === cookie `cz_player_csrf`).
   - `EmeraldSlotsPocWorkspace.tsx` (`:146-149`), `runtime-controllers.ts` (`:94-97`), `MinesVisualDemo.tsx`, `WheelVisualDemo.tsx` e `JackpotVisualDemo.tsx` atualizados para enviar `x-csrf-token`.
2. **Isolamento de dono em Mines (`00865dcc`):** `arcade-round-engine.ts` vincula `ActiveMinesSession.ownerId` a `access.actor.id`; acesso cross-actor retorna `403`.
3. **Política de senha NIST SP 800-63B / OWASP ASVS (`c7207430`):**
   - `apps/backoffice/src/lib/security/argon2.ts:45-63`: aceita **12 a 128 caracteres**, passphrases com espaços/Unicode, exige `>= 4` caracteres distintos, blocklist de 21 termos normalizados (`esmeralda`, `corezero`, etc.) e bloqueio de sequências triviais — removendo exigência arbitrária de símbolo/maiúscula introduzida em `7541814b`.
   - **Lacuna mantida aberta honestamente:** `apps/player/src/lib/validation/register-validation.ts:47,91` e `PlayerRegisterForm.tsx:27` (Terminal B) ainda validam mínimo 6 chars no cliente (`HIGH-006 = PARTIALLY_FIXED`).
4. **Financial Core dual/duplicate auth fail-closed (`00865dcc`):**
   - `services/financial-core/internal/api/server.go:186-206`: rejeita com `401` envio simultâneo de `X-API-Key` + `Authorization: Bearer` e agora também múltiplos cabeçalhos `Authorization` ou `X-API-Key` via `r.Header.Values(...)`.

## 2. Matriz de Testes Negativos Executada

- JWT `nbf` futuro, sem `jti`, `aud` errada, `iss` errado, `exp` vencido, sem `sub` -> `401` (`hardened_auth_integration_test.go`).
- Revogação persistida em PG + fail-closed (`503`) sem store de revogação -> PASS.
- Replay de cookie raw após `logout` no live stack (`:13102`) -> `401`.
- Cross-user BOLA (`/api/wallet`, `/api/pam/profile`, `mines_pick`/`mines_cashout` cruzados) -> `403`.
- Sem sessão ou sem `x-csrf-token` ou `Sec-Fetch-Site: cross-site` em `/api/play/round` / `/api/play/arcade` -> `401` / `403`.
- `RolePlayer` em escrow `release` / `capture` -> `403` no live FC (`:18080`).
- `/api/services/health` (usado por `PlayerShell` pré-login) e `/api/verify` (`Origin`-checked stateless verifier) permanecem sem bloqueio de sessão nesta etapa para preservar UX da home, documentados como ressalvas residuais em `AUDIT-A-HIGH-001`.
