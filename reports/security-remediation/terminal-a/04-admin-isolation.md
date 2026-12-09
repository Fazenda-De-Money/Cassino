# 04 — Isolamento Administrativo (Onda 0D)

- **Commits:** `a9fe6581`, `daedc088`
- **Achados:** `AUDIT-A-CRIT-005` (`FIXED_VERIFIED`), `AUDIT-A-MED-008` (`NOT_STARTED`).

## 1. Remoção Completa do Painel Administrativo no Player (`apps/player`)

1. Removido `apps/player/src/app/admin/page.tsx` (`-504` linhas).
2. Removido endpoint `apps/player/src/app/api/admin/risk/route.ts` (`-83` linhas).
3. Removidos `verifyAdminPin`, hint local `"COREZERO-ADMIN"` e referência de rota `/admin` de `apps/player/src/lib/server/admin-risk-store.ts` e `apps/player/tests/unit/admin-risk-and-audio.test.ts`.
4. Adicionada suíte unitária `apps/player/tests/unit/security-admin-isolation.test.ts` garantindo ausência dos artefatos de rota admin e sem exposição de PIN.

## 2. Verificação Pós-Build e Runtime

- Busca recursiva em `apps/player/.next/` confirmou **0 ocorrências** de `/api/admin/risk`, `COREZERO-ADMIN` ou `defaultLocalPinHint` e **0 rotas** `*admin*` em `.next/server/app`.
- Teste HTTP ao vivo no build de produção do Player (`127.0.0.1:13102`):
  - `GET /admin` -> **`404`**
  - `GET /api/admin/risk` -> **`404`**
- No `deploy/cais/compose.staging.yml`, `backoffice-pam` (`cz_edge_admin` + `cz_app_internal`) e `player` (`cz_edge_player` + `cz_app_internal`) permanecem builds/serviços separados e sem `cz_data_private`.

## 3. Pendência Arquitetural de Rede (`AUDIT-A-MED-008`)

- Acesso VPN/Zero Trust/mTLS e passkeys WebAuthn para o Backoffice permanecem não configurados na camada de proxy/CAIS nesta etapa local (`NOT_STARTED`).
