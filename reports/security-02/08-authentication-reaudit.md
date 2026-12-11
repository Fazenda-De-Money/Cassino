# 08 — Reauditoria de Autenticação, Sessões, Autorização e Maker-Checker

## 1. Contrato de Senhas (PAM: 12 a 128 Caracteres)
- **Implementado no servidor (`apps/backoffice/src/lib/security/argon2.ts:45-63`):**
  - Comprimento mínimo `12` e máximo `128` caracteres (`validatePasswordStrength`).
  - Hash `Argon2id` (`crypto.argon2Sync`, defaults `memory=19456 KiB`, `passes=2`, `parallelism=1`, `tagLength=32`).
  - Suporta frases-passe com espaços, múltiplos scripts Unicode e colagem (`passUnicode` aceito com `201` em `AUTH-05`).
  - Exige ao menos `4` caracteres distintos e bloqueia `TRIVIAL_SEQUENCES` (`0123456789`, `9876543210`, `abcdefghijklmnopqrstuvwxyz`, `qwertyuiopasdfghjklzxcvbnm`) e `COMMON_WEAK_PASSWORDS`.
- **Achado real durante teste ao vivo (`AUTH-02`):** `COMMON_WEAK_PASSWORDS` (`argon2.ts:3-25`) contém apenas **22 entradas** (`password1234` é rejeitada com `400`, mas **`password123456` foi aceita com `201`**).
- **Declaração honesta NIST SP 800-63B:** **NÃO** é possível afirmar conformidade integral com NIST SP 800-63B enquanto a blocklist tiver apenas 22 senhas em memória em vez de dicionário amplo de credenciais comprometidas (ex.: top 10k/HIBP k-anonymity offline).

## 2. Sessões, Logout, CSRF e Anti-Replay TOTP
- **Cookies (`pam-proxy.ts`, `csrf.ts`):** host-only (sem `Domain`), `HttpOnly` nos tokens de acesso/refresh, `SameSite=Lax` (access/csrf) / `SameSite=Strict` (`refresh`), atributo `Secure` espelhado corretamente em requisições HTTPS/proxied; corrigida simetria em `apps/player/src/app/api/auth/me/route.ts:15` (`clearPlayerSessionCookies(denied, req)`).
- **CSRF + Origin (`fc7051f8` + `verify/route.ts`):** `403` sem header `x-csrf-token`, divergente, `Origin` externo ou `Sec-Fetch-Site: cross-site` (`CSRF-R1..R6`, `CSRF-A1..A6`, `VER-01` aprovados). Logout recusado com `403` mantém sessão e cookies intactos (`SESS-05`); logout com CSRF válido revoga a família e retorna `401` em qualquer replay (`SESS-06..08`).
- **Ressalva técnica em `/api/v1/auth/logout` (`apps/backoffice/src/app/api/v1/auth/logout/route.ts:7`):** se o access token já expirou no navegador mas o refresh cookie ainda existe, `authorizeRequest(req)` retorna `401` antes de `logoutSession(...)`. O proxy do Player (`status !== 403`) limpa os cookies no cliente, porém a sessão só expira no SQLite naturalmente ou ao tentar `refresh`. Recomendada revogação por refresh cookie como melhoria pós-integração.
- **Anti-replay TOTP (`BO-04b`):** validado em HTTP ao vivo (`usr_superadmin_01`) que reutilizar o mesmo código de 6 dígitos na mesma janela de 30s após login MFA bem-sucedido é rejeitado com `401` via coluna `mfa_last_step`.

## 3. Endurecimento de Autorização & Maker-Checker (`232c7afa`)
1. **Teto em `ROLE_PERMISSION_UPDATE` (`maker-checker-service.ts:57-77,252`):**
   - Proíbe estaticamente conceder `admin:permissions:write` a qualquer papel diferente de `SUPER_ADMIN`.
   - Exige `ROLE_HIERARCHY >= ADMIN` para `admin:users:role` e `admin:settings:write`, e `>= COMPLIANCE` para `admin:users:read_pii`.
   - Na execução (`executeApprovedPayload`), um Checker não `SUPER_ADMIN` só pode aprovar alterações para papéis de hierarquia estritamente inferior (`ROLE_HIERARCHY[checker.role] > ROLE_HIERARCHY[targetRole]`).
2. **Hierarquia e auto-revisão em `user_verifications` (`admin-service.ts:196-225`, `verifications/route.ts:17`):**
   - Adicionado `requireMfaStepUp: true` em `PATCH /api/v1/admin/users/[id]/verifications`.
   - Bloqueio explícito de auto-revisão (`targetUserId === actor.id` → `403 SELF_REVIEW_FORBIDDEN`), bloqueio de contas `CLOSED` (`409 ACCOUNT_CLOSED_IMMUTABLE`) e exigência de `ROLE_HIERARCHY[actor.role] >= ROLE_HIERARCHY[target.role]` (`403 ROLE_HIERARCHY_VIOLATION`).
