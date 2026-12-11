# 07 — Contrato de Permissões para `SECURITY-03` (`PLAYER-SERVICES-01`)

> Preservação estrita dos arquivos centrais de segurança do Terminal A (`bootstrap.ts`, `rbac.ts`, `guard.ts`, `types.ts`, `schema.ts`).

## 1. Implementação Fail-Closed Atual (`apps/backoffice/src/lib/support/support-authz.ts`)
- Toda rota em `/api/v1/admin/support/**` exige via `authorizeSupportAdmin`:
  1. Sessão administrativa ativa com verificação MFA concluída (`requireAdmin: true`).
  2. Papel explicitamente autorizado: `SUPPORT`, `COMPLIANCE`, `ADMIN`, `SUPER_ADMIN` (`FINANCIAL_ANALYST`, `SECURITY_ANALYST` e `PLAYER` recebem HTTP 403).
  3. Permissão base `admin:users:read` (leitura) ou `admin:users:write` (escrita).
  4. **Ativação automática de RBAC granular:** assim que `role_permissions` contiver qualquer linha `permission LIKE 'admin:support:%'`, `authorizeSupportAdmin` e `canAccessSupportPermission` exigem a permissão granular exata (inclusive filtrando `m.is_internal = 0` se `admin:support:notes:read` faltar ao papel).

## 2. Ações Esperadas do Terminal A na Missão `SECURITY-03`
Adicionar em `types.ts`, `rbac.ts` (`DEFAULT_ROLE_PERMISSIONS`) e seed/bootstrap:
- `admin:support:read`
- `admin:support:reply`
- `admin:support:assign`
- `admin:support:close`
- `admin:support:notes:read`
- `admin:support:notes:write`
- `admin:support:attachments:read`

O manifesto máquina-legível encontra-se em `reports/player-services-01/permissions-manifest.json`.
