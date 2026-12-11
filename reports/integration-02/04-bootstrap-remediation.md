# 04 — F03-OPS-01: bootstrap estrutural de RBAC

## Causa-raiz
- `DEFAULT_ROLE_PERMISSIONS` e os `env_settings` de segurança eram gravados **apenas** dentro de `seedDatabase()` (`src/db/seed.ts`).
- Essa função lança `SYNTHETIC_SEED_FORBIDDEN_IN_PRODUCTION` quando `NODE_ENV=production` sem `IGC_ALLOW_SYNTHETIC_SEED=true`.
- Resultado: em produção legítima, `role_permissions` e `env_settings` ficavam vazias. O RBAC negava tudo e `admin_require_mfa` era tratado como corrompido (fail-closed).
- Agravante: `pnpm seed` não rodava em Node puro (aliases `@/` e imports de tipo sem `type`), defeito anterior a esta mudança.

## Separação implementada
| Etapa | Onde | Ambiente | Comportamento |
|---|---|---|---|
| 1. Migrações estruturais | `schema.ts` (+ `bootstrap_state`) | todos | `CREATE TABLE IF NOT EXISTS` |
| 2. Bootstrap obrigatório | `db/bootstrap.ts` | todos | RBAC padrão + 5 settings de segurança; transacional, versionado (`SECURITY_BASELINE_VERSION=1`) e aplicado uma vez; banco legado com grants preserva o estado atual |
| 3. Seed sintético | `db/seed.ts` | dev/test, ou produção com opt-in explícito | só usuários sintéticos + `lab_banner_enabled` |
| 4. Provisionamento autorizado | `db/provision-admin.ts` + `pnpm provision:admin` | operador | só o 1º SUPER_ADMIN; senha via ambiente com a política do PAM; TOTP obrigatório; URI só em arquivo 0600; auditado |
| 5. Validação na inicialização | `validateSecurityBaseline` em `getDb()` | todos | falha fechado e o banco não entra em cache |

## Regras de falha fechada
- `BOOTSTRAP_MARKER_MISSING`
- `SETTING_MISSING:*`
- `SETTING_INVALID:*`
- `ADMIN_MFA_NOT_ENFORCED_IN_PRODUCTION`
- `GRANT_UNKNOWN:*`
- `GRANT_ABOVE_CEILING:*`: usa `staticPermissionCeiling`, agora fonte única também para o maker-checker.
- `SUPER_ADMIN_PERMISSION_MISSING:*`

## Não feito (por restrição)
- Nenhum admin com senha padrão.
- Nenhum seed em configuração de produção.
- Nenhum bypass de autenticação.
- Nenhuma permissão nova.

## Testes
| Cenário | Evidência | Resultado |
|---|---|---|
| Banco vazio, produção sem seed | `bootstrap-f03-ops-01.test.ts` | PASS |
| Banco existente (legado sem marcador) | idem | PASS |
| Bootstrap repetido / revogação preservada | idem | PASS |
| Falha parcial → rollback completo | idem (trigger `RAISE(ABORT)`) | PASS |
| Permissão crítica ausente → falha fechado | idem | PASS |
| Permissões inconsistentes → falha fechado | idem | PASS |
| `admin_require_mfa=false` em produção → falha | idem | PASS |
| Teto maker-checker = teto do bootstrap | idem | PASS |
| Admin provisionado + login com MFA | idem | PASS |
| Ao vivo: `next start` produção sem seed (:3825 efêmero) | `evidence/f03-ops-01-live.json` | 6/6 PASS (111 grants, 1 operador, 0 sintéticos) |
| CLI Node puro: seed dev / seed prod / provision ×2 | log local | 10 usuários / 0 usuários + 111 grants / criado / 2º recusado |

## Status
- **F03_OPS_01_STATUS = RESOLVED_LOCAL** (`2be7a398`, `63b73639`).
- **Limitação mantida no backlog:** `mfa_secret_enc` ainda é armazenado sem cifra. É o item "proteção de material MFA" do backlog de A.
