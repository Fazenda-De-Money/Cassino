# Relatório de Auditoria Independente de Segurança & Code Review — Missão 03 (`apps/backoffice`)

> Auditoria independente pós-implementação do módulo Player Account Management (PAM), Autorização, Back-Office e Rewards Engine (`IGAMING_CORE`).

## 1. Escopo, Módulos Analisados e Contratos

- **Diretório auditado:** `apps/backoffice/` (113 arquivos em `src/` + `next.config.ts` + suítes em `tests/`).
- **Módulos revisados:**
  - Segurança e criptografia (`src/lib/security/{argon2,jwt,totp,csrf,rate-limit,audit,sanitize,rbac,guard}.ts`)
  - Persistência e invariantes SQLite (`src/db/{schema,connection,seed}.ts`)
  - Serviços de domínio (`src/lib/services/{auth-service,pam-service,maker-checker-service,rewards-service,admin-service}.ts`)
  - Route Handlers (`/api/v1/auth/*`, `/api/v1/pam/*`, `/api/v1/admin/*`, `/api/v1/rewards/convert`) e `src/proxy.ts`
  - UI Next.js/React (`src/components/*`, `src/app/{login,register,recover,player/**,backoffice/**}`)
- **Análise de contratos entre módulos (`core-zero`):**
  - `apps/backoffice` mantém isolamento explícito de schema SQLite (`IGC_DB_PATH`) e não modifica nem escreve diretamente sobre `go.mod`, `internal/` ou `migrations/` das Missões 01/02/04.
  - Projeções `virtual_wallets`, `ledger_entries` (`CONFIRMED`) e `game_rounds` são estritamente somente leitura no Back-Office, protegidas por HTTP `403` e triggers SQLite.

---

## 2. Resultado dos Scanners & Ferramentas

| Ferramenta | Escopo / Configuração | Resultado Inicial | Resultado Pós-Correção |
| :--- | :--- | :--- | :--- |
| **Semgrep OSS (`1.188.0`)** | `p/security-audit`, `p/typescript`, `p/nextjs`, `p/owasp-top-ten`, `p/react`, `p/jwt` + `apps/backoffice/.semgrep-pam.yml` (113 arquivos) | 0 findings em rulesets comunitárias; `.semgrep/core-zero-rules.yml` falhou parse na linha 29 (arquivo de outra missão) | **0 findings, 0 errors** com rulesets comunitárias + `.semgrep-pam.yml` |
| **CodeQL CLI** | Análise semântica local | Binário `codeql` ausente no ambiente local (pipeline configurada em `.github/workflows/ci.yml`) | **Não executado localmente** (coberto por workflow CI) |
| **ESLint (`9.39.5`)** | `eslint-config-next/core-web-vitals` + `typescript` | Falha de configuração (sem `eslint.config.mjs` local) → após criação: 14 erros `react-hooks/set-state-in-effect` + 2 warnings `no-unused-vars` | **0 erros, 0 warnings** |
| **TypeScript (`tsc --noEmit`)** | `strict: true` | 0 erros | **0 erros** |
| **Vitest (`4.1.12`)** | Unitários + Segurança (12 vetores) + Regressões (`AUD-001`..`AUD-010`) | 20/20 antes das regressões | **27/27 testes aprovados** (4 arquivos) |
| **Next.js Build (`16.5.0`)** | Compilação produção Turbopack (70 rotas) | Warning de `turbopack.root` por lockfiles | **Build limpo (0 warnings, 0 erros)** |
| **Playwright (`google-chrome`)** | E2E contra build de produção (`127.0.0.1:3105`) | 2/2 cenários aprovados | **2/2 cenários aprovados** |

---

## 3. Achados Identificados, Correções e Regressões

### `AUD-001` — Escalada de Hierarquia e Estado em `USER_ROLE_CHANGE` / `USER_STATUS_CHANGE`
- **Severidade:** `P1 — Alta (Autorização)`
- **Arquivo e linha:** `src/lib/services/maker-checker-service.ts:103-114` e `src/app/api/v1/admin/users/[id]/route.ts:9-40`
- **Causa raiz:** `USER_ROLE_CHANGE` não validava a hierarquia `ROLE_HIERARCHY[checker.role] >= ROLE_HIERARCHY[target.role]`, nem revogava `refresh_token_history`, nem impedia payload sem `status`/`role` no `AdminUserActionSchema`, nem bloqueava reativação de conta `CLOSED` ou suspensão prematura de `SELF_EXCLUDED`.
- **Impacto:** Dois operadores `ADMIN` podiam rebaixar um `SUPER_ADMIN`, criar solicitações com payload incompleto que só falhavam na aprovação, ou reativar contas encerradas/autoexcluídas sem crivo de Compliance.
- **Evidência:** Inspeção manual de `maker-checker-service.ts:80-115` e `admin/users/[id]/route.ts:9-16`.
- **Correção implementada:** Adicionado `.superRefine()` em `AdminUserActionSchema`, verificação de existência/hierarquia/estado `CLOSED` na rota `PATCH /api/v1/admin/users/[id]`, e travas em `executeApprovedPayload` bloqueando reativação de `CLOSED`, exigindo `COMPLIANCE`/`SUPER_ADMIN` para reativar `SELF_EXCLUDED` ativo, validando hierarquia no `USER_ROLE_CHANGE` e revogando `refresh_token_history`.
- **Teste de regressão:** `AUD-001` em `tests/integration/audit-regressions.test.ts`.
- **Resultado após correção:** Corrigido e aprovado.

### `AUD-002` — Bypass de Rate Limit no MFA, `mfaChallengeToken` Reutilizável e `require("@/...")`
- **Severidade:** `P1 — Alta (Autenticação)`
- **Arquivo e linha:** `src/lib/services/auth-service.ts:346-439`
- **Causa raiz:** `loginUser` limpava o rate limit antes de validar o `totpCode`; `verifyMfaLoginChallenge` não aplicava rate limit em códigos TOTP, não registrava o `jti` do desafio para impedir reuso dentro dos 300s de TTL e usava `require("@/lib/security/jwt")` inline.
- **Impacto:** Um atacante com senha vazada podia testar códigos TOTP de 6 dígitos sem lockout, ou reutilizar o mesmo `mfaChallengeToken` em múltiplas sessões durante o TTL.
- **Evidência:** Inspeção manual de `auth-service.ts:346-425`.
- **Correção implementada:** Criada tabela `used_mfa_challenges`, movido `verifyAccessToken` para import estático ES, adicionado rate limit dedicado (`mfa:<userId>`) com auditoria e alerta `MFA_BRUTE_FORCE_DETECTED` em ambos os fluxos, e marcação transacional de uso único de `payload.jti`.
- **Teste de regressão:** `AUD-002 & AUD-003` em `tests/integration/audit-regressions.test.ts`.
- **Resultado após correção:** Corrigido e aprovado.

### `AUD-003` — Sobrescrita Silenciosa de MFA Ativo em `/api/v1/pam/mfa/setup`
- **Severidade:** `P1 — Alta (Autenticação)`
- **Arquivo e linha:** `src/lib/services/pam-service.ts:181-199` e `src/app/api/v1/pam/mfa/setup/route.ts:5-9`
- **Causa raiz:** `setupMfaSecret` sobrescrevia `mfa_secret_enc` mesmo quando `mfa_enabled = 1` sem exigir senha atual nem código TOTP; além disso, a rota não possuía `try/catch` com `handleApiError`.
- **Impacto:** Sessão sequestrada conseguia trocar o segredo MFA sem conhecer a senha atual da conta, e erros de serviço retornavam 500 em vez de 409.
- **Evidência:** Inspeção manual de `pam-service.ts:181-187` e falha inicial capturada pelo teste de regressão em `mfa/setup/route.ts:8`.
- **Correção implementada:** Bloqueio explícito `409 MFA_ALREADY_ENABLED` em `setupMfaSecret` quando `mfa_enabled === 1` e tratamento via `handleApiError` em `src/app/api/v1/pam/mfa/setup/route.ts`.
- **Teste de regressão:** `AUD-002 & AUD-003` em `tests/integration/audit-regressions.test.ts`.
- **Resultado após correção:** Corrigido e aprovado.

### `AUD-004` — Política `admin_require_mfa` Inócua, `idle_expires_at` Ignorado no Refresh e Falta de `Origin` Check no Refresh
- **Severidade:** `P1 — Alta (Autorização & Sessão)`
- **Arquivo e linha:** `src/lib/security/guard.ts:191-197`, `src/lib/services/auth-service.ts:496-515`, `src/app/api/v1/auth/refresh/route.ts:7-25`
- **Causa raiz:** A configuração `admin_require_mfa` existia em `env_settings` mas nunca era verificada no `authorizeRequest`; `refreshSession` não checava `idle_expires_at`; `/api/v1/auth/refresh` não validava cabeçalhos `Origin`/`Referer`.
- **Impacto:** Sessões ociosas além do timeout podiam ser renovadas via refresh token, e a política de MFA obrigatório para administradores não produzia efeito.
- **Evidência:** Inspeção manual de `guard.ts`, `auth-service.ts` e `auth/refresh/route.ts`.
- **Correção implementada:** `guard.ts` passa a enforçar `admin_require_mfa = 'true'` retornando `403 ADMIN_MFA_REQUIRED` com auditoria; `refreshSession` valida `idle_expires_at > now`; `/api/v1/auth/refresh` valida `verifySameOriginHeaders(req)` retornando `403` sem apagar cookies legítimos.
- **Teste de regressão:** `AUD-004` em `tests/integration/audit-regressions.test.ts`.
- **Resultado após correção:** Corrigido e aprovado.

### `AUD-005` — Bypass de Brute Force via Spoofing de `X-Forwarded-For` e Falta de Checagem de `Referer` no CSRF
- **Severidade:** `P1 — Alta (Autenticação & CSRF)`
- **Arquivo e linha:** `src/lib/services/auth-service.ts:253`, `src/lib/security/guard.ts:19-22`, `src/lib/security/csrf.ts:64-75`
- **Causa raiz:** O bucket de rate limit dependia do primeiro IP de `X-Forwarded-For` (`login:${email}:${ipHash}`), permitindo contornar o limite rotacionando o cabeçalho; `verifyCsrfRequest` ignorava `Referer` quando `Origin` vinha ausente.
- **Impacto:** Ataques de força bruta/credential stuffing com `X-Forwarded-For` forjado ignoravam o lockout.
- **Evidência:** Inspeção manual de `auth-service.ts:253` e `csrf.ts:64-75`.
- **Correção implementada:** Rate limiting duplo simultâneo por conta (`login:acct:${email}`) e por IP (`login:ip:${ipHash}`) e validação de `Referer` em `verifySameOriginHeaders` quando `Origin` está ausente.
- **Teste de regressão:** `AUD-005` em `tests/integration/audit-regressions.test.ts`.
- **Resultado após correção:** Corrigido e aprovado.

### `AUD-006` — Janela TOCTOU em Rewards/Maker-Checker e Estado Órfão Após Rejeição
- **Severidade:** `P0/P2 — Crítica (Concorrência & Consistência)`
- **Arquivo e linha:** `src/lib/services/rewards-service.ts:187-360`, `src/lib/services/maker-checker-service.ts:155-308`, `src/db/schema.ts:358`
- **Causa raiz:**
  1. `requestRewardGrant` e `requestCampaignActivation` validavam estado fora da transação de criação da `approval_request`.
  2. `approveRequest` lia a solicitação fora de transação e não revalidava elegibilidade/risco/campanha ao efetivar `REWARD_GRANT`.
  3. `rejectRequest` não revertia `reward_grants` (`PENDING_APPROVAL`) nem `reward_campaigns` (`PENDING_APPROVAL`), e a constraint `UNIQUE` de `reward_grants` bloqueava novas concessões mesmo após `REVOKED`.
  4. `refreshSession` e `confirmPasswordReset` liam estado fora da transação de mutação.
- **Impacto:** Concessões rejeitadas queimavam permanentemente a cota do período; um jogador que passasse a risco elevado entre pedido e aprovação ainda podia receber pontos; corridas concorrentes em aprovação/refresh/reset podiam agir sobre estado obsoleto.
- **Evidência:** Inspeção manual e erro `500` na constraint `UNIQUE` capturado durante o teste de regressão `AUD-006`.
- **Correção implementada:** Transações atômicas `BEGIN IMMEDIATE` cobrindo leitura+validação+gravação em `requestRewardGrant`, `requestCampaignActivation`, `approveRequest`, `rejectRequest`, `refreshSession` e `confirmPasswordReset`; revalidação de elegibilidade/risco na efetivação de `REWARD_GRANT`; limpeza automática de estado pendente em `rejectRequest`; substituição da constraint por índice único parcial `WHERE status != 'REVOKED'` em `schema.ts`.
- **Teste de regressão:** `AUD-006` em `tests/integration/audit-regressions.test.ts`.
- **Resultado após correção:** Corrigido e aprovado.

### `AUD-007` — Falta de Validação de Valores em `env_settings` e Guard Estático em `role_permissions`
- **Severidade:** `P1 — Alta (Governança & Segurança)`
- **Arquivo e linha:** `src/app/api/v1/admin/settings/route.ts:31-51`, `src/app/api/v1/admin/permissions/route.ts:26-46`, `src/lib/services/maker-checker-service.ts:117-141`
- **Causa raiz:** Qualquer string arbitrária podia ser gravada em `env_settings` (ex.: `brute_force_max_attempts = "99999"` ou `"abc"`), e `ROLE_PERMISSION_UPDATE` permitia conceder permissões `admin:*` a `PLAYER` ou remover `admin:permissions:write` de `SUPER_ADMIN`.
- **Impacto:** Desativação acidental ou maliciosa dos controles de sessão/brute-force e quebra da segregação entre jogadores e back-office.
- **Evidência:** Inspeção manual das rotas e de `maker-checker-service.ts`.
- **Correção implementada:** `validateEnvSettingValue` e `validateRolePermissionChange` aplicados tanto na criação da solicitação Maker quanto na execução pelo Checker.
- **Teste de regressão:** `AUD-007 & AUD-008` em `tests/integration/audit-regressions.test.ts`.
- **Resultado após correção:** Corrigido e aprovado.

### `AUD-008` — Paginação Sem Sanitização (`LIMIT -1` DoS), `refresh_token_history` na Troca de Senha e Null Guards
- **Severidade:** `P2/P3 — Média (Consistência & Disponibilidade)`
- **Arquivo e linha:** `src/lib/services/admin-service.ts:69-369`, `src/lib/services/pam-service.ts:82-98,326,381`
- **Causa raiz:** Parâmetros negativos ou `NaN` em `pageSize`/`page` passavam sem clamping para `LIMIT ? OFFSET ?` (em SQLite `LIMIT -1` retorna todas as linhas); `changeOwnPassword` não revogava `refresh_token_history` das demais sessões; `updatePrivacySettings` e `updatePlayerLimits` assumiam registro não nulo sem guarda.
- **Impacto:** Degradação de leitura sem limite de paginação, refresh tokens de outras sessões válidos após troca de senha, e possíveis `TypeError` em casos extremos.
- **Evidência:** Inspeção manual de `admin-service.ts` e `pam-service.ts`.
- **Correção implementada:** Adicionado `sanitizePagination` em todas as 7 listagens de `admin-service.ts`, revogação explícita de `refresh_token_history` em `changeOwnPassword` e `ServiceError(404)` explícito quando faltarem registros de privacidade/limites.
- **Teste de regressão:** `AUD-007 & AUD-008` em `tests/integration/audit-regressions.test.ts`.
- **Resultado após correção:** Corrigido e aprovado.

### `AUD-009` — ESLint Não Funcional no Workspace, Regras React 19 Hooks e `turbopack.root`
- **Severidade:** `P4 — Manutenibilidade & Ferramental`
- **Arquivo e linha:** `apps/backoffice/eslint.config.mjs` (ausente), `apps/backoffice/next.config.ts`, `src/components/providers/ThemeProvider.tsx:21` e 13 páginas client
- **Causa raiz:** `apps/backoffice` não possuía `eslint.config.mjs`, fazendo `pnpm lint` falhar com erro do ESLint 9; 13 páginas chamavam `load()` (com `setLoading(true)` síncrono) diretamente dentro de `useEffect`, violando `react-hooks/set-state-in-effect`.
- **Impacto:** Gate de lint quebrado e possíveis re-renders em cascata no React 19.
- **Evidência:** Execução de `pnpm lint` (14 erros e 2 warnings iniciais).
- **Correção implementada:** Criado `eslint.config.mjs` (Next Core Web Vitals + TypeScript), criado `.semgrep-pam.yml`, configurado `turbopack.root` em `next.config.ts`, ajustado agendamento assíncrono nos efeitos afetados e removidos imports não usados em `security.test.ts`.
- **Teste de regressão:** `pnpm lint`, `pnpm typecheck` e `pnpm build` executados com 0 erros e 0 warnings.
- **Resultado após correção:** Corrigido e aprovado.

### `AUD-010` — Segredo JWT Estático Hardcoded de Fallback (`CWE-798`)
- **Severidade:** `P1 — Alta (Criptografia)`
- **Arquivo e linha:** `src/lib/security/jwt.ts:18-21`
- **Causa raiz:** `getJwtSecret()` usava fallback literal `"igaming-core-lab-only-hmac-secret-key-2026-dev"` mesmo quando `NODE_ENV === "production"`.
- **Impacto:** Se implantado sem `IGC_JWT_SECRET`, qualquer agente que conhecesse o código-fonte poderia forjar tokens de acesso válidos.
- **Evidência:** Inspeção manual de `jwt.ts:19`.
- **Correção implementada:** Falha fechada obrigatória (`Error("IGC_JWT_SECRET_REQUIRED_IN_PRODUCTION")`) quando `NODE_ENV === "production"` sem `IGC_JWT_SECRET` (salvo opt-in explícito `IGC_ALLOW_EPHEMERAL_LAB_SECRET=true`), validação de comprimento mínimo (`>= 32`), geração de segredo efêmero CSPRNG (`crypto.randomBytes(32)`) em dev/test, e criação de `.env.example`.
- **Teste de regressão:** `AUD-010` em `tests/integration/audit-regressions.test.ts`.
- **Resultado após correção:** Corrigido e aprovado.

---

## 4. Limitações Externas Registradas (Fora do Escopo da Missão 03)

1. O binário local `codeql` não está instalado nesta máquina; a análise CodeQL do repositório encontra-se definida em `.github/workflows/ci.yml` para execução em CI.
2. O arquivo compartilhado `.semgrep/core-zero-rules.yml` (mantido fora do diretório da Missão 03) apresentou erro de parsing YAML na linha 29 (`host: "0.0.0.0"` sem aspas externas no padrão Semgrep) e não foi editado para preservar o isolamento entre missões paralelas; a varredura de SAST da Missão 03 foi executada com as rulesets oficiais do Semgrep + `apps/backoffice/.semgrep-pam.yml` com **0 achados**.

---

## 5. Veredito Final

**`APPROVED_WITH_LIMITATIONS`**
