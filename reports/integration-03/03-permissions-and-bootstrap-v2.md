# 03 — Permissões e Bootstrap V2 (`SECURITY_BASELINE_VERSION = 2`)

- **Estado verificado em `pam.db`:** `bootstrap_state` (`key = 'security_baseline'`, `version = 2`), **`39` permissões distintas**, **`142` grants** na matriz mínima (`111` v1 preservados + `31` delta v2).
- **Segregação estática e maker-checker:** verificada ao vivo (`e2e-06-mfa-permissions.json`): tentativa de conceder `admin:analytics:read` ao papel `SUPPORT` é bloqueada (`403 PRIVILEGED_PERMISSION_FORBIDDEN`, commit `35c8d2bc`).

## Matriz Ao Vivo Verificada (`evidence/permissions-matrix-live.json`)

| Papel | CMS leitura | CMS rascunho | Analytics | Monitoramento | Export CSV | Suporte fila |
|---|---|---|---|---|---|---|
| `SUPPORT` | `403` | `403` | `403` | `403` | `403` | `200` |
| `FINANCIAL_ANALYST` | `403` | `403` | `200` | `200` | `403` | `403` |
| `SECURITY_ANALYST` | `403` | `403` | `200` | `200` | `403` | `200` |
| `COMPLIANCE` | `200` | `403` | `200` | `200` | `403` | `200` |
| `ADMIN` | `200` | `201` | `200` | `200` | `403` | `200` |
| `SUPER_ADMIN` | `200` | `201` | `200` | `200` | `200` | `200` |

Permissões do Player reconciliadas sem fallback: `pam:preferences:write` (preferências/avatar) e `pam:notifications:read` (notificações), sempre vinculadas ao `actor.id` da sessão.
