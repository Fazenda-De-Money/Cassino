# 05 — Auditoria de Privacidade da API Administrativa (`Backoffice`)

## 1. Problema Identificado na Revisão
Embora a interface React `/backoffice/users` aplicasse mascaramento visual (`maskEmail`), os endpoints JSON do Backoffice devolviam o campo `email` integral em claro para qualquer operador autorizado à listagem — contornando minimização de dados (LGPD) e expondo PII em tráfego HTTP/cache/logs. O Round 2 identificou ainda que `/api/v1/admin/rewards` (`rewards-service.ts:24`) expunha `u.email` em `grants` para `SUPPORT` e `FINANCIAL_ANALYST`.

## 2. Remediação Server-Side Aplicada (`a309153a`, `232c7afa`, `0faae93a`)

1. **Nova permissão granular `admin:users:read_pii`:**
   - Definida em `apps/backoffice/src/lib/types.ts` e concedida por padrão apenas a `COMPLIANCE`, `ADMIN` e `SUPER_ADMIN` (`rbac.ts:60,85,113`).
   - Protegida por teto estático em `maker-checker-service.ts`: não pode ser concedida a papéis abaixo de `COMPLIANCE`.
2. **Mascaramento server-side por padrão (`maskEmailServer`):**
   - `admin-service.ts:97-112` (`maskEmailServer` / `maskEmailRow`): preserva apenas os 2 primeiros caracteres da parte local + domínio (`pl***@lab.igaming.test`) e marca `email_masked: true` em:
     - `listUsersAdmin` (`GET /api/v1/admin/users`)
     - `getUserDetailAdmin` (`GET /api/v1/admin/users/[id]`)
     - `listWalletsAdmin` (`GET /api/v1/admin/wallets`)
     - `listTransactionsAdmin` (`GET /api/v1/admin/transactions`)
     - `listRoundsAdmin` (`GET /api/v1/admin/rounds`)
     - `listSessionsAdmin` (`GET /api/v1/admin/sessions`)
     - `GET /api/v1/admin/approvals` (`maker_email` mascarado server-side)
   - `rewards-service.ts:22-37` (`listRewardsOverview`): `grants` retorna `email` mascarado via `maskEmailServer` e `email_masked: true` em `GET /api/v1/admin/rewards`.
3. **Fluxo controlado de revelação (`?revealEmail=true`):**
   - Disponível exclusivamente em `/api/v1/admin/users` e `/api/v1/admin/users/[id]`.
   - Exige simultaneamente: papel administrativo ativo, permissão `admin:users:read_pii`, sessão com `mfaVerified = true` (`requireMfaStepUp`), e gera evento obrigatório na trilha append-only (`ADMIN_USER_PII_REVEALED`).
4. **Política anti-cache (`Cache-Control: no-store`):**
   - Aplicada nas respostas individuais e reforçada globalmente em `apps/backoffice/next.config.ts:54-57` para `/api/v1/:path*`.

## 3. Evidência e Nota Residual (`LOW`)
- **Testes automatizados:** `security-admin-privacy.test.ts` (4 suítes em Vitest) + 8 verificações HTTP ao vivo (`BO-PII-users`, `wallets`, `tx`, `rounds`, `sessions`, `approvals`, `rewards`, `BO-PII-reveal`) aprovadas no `CODE_HEAD = 0faae93a`.
- **Nota `LOW` residual (`admin-service.ts:22-40`):** `GET /api/v1/admin/users?search=...` executa filtro SQL `LOWER(u.email) LIKE ?` mesmo para papéis sem `admin:users:read_pii` (ex.: `SUPPORT`). Recomenda-se restringir o filtro por `email` completo a detentores de `admin:users:read_pii` no ciclo pós-integração para eliminar oráculo de busca por e-mail.
