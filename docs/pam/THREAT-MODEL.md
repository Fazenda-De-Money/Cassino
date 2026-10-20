# Threat Model — PAM, Autorização, Back-Office & Rewards Engine (`IGAMING_CORE`)

## 1. Diagrama de Fronteiras de Confiança

```mermaid
flowchart LR
  U["Navegador (Player / Operador)"] -->|"HTTPS / Cookies HttpOnly + x-csrf-token"| P["Next.js Proxy (roteamento UX apenas)"]
  P --> API["Route Handlers /api/v1/* (Fronteira de Confiança)"]
  API -->|"1. Zod .strict() + Sanitize"| G["6-Point Guard (JWT + Session DB + Active Status + RBAC + ABAC + Ownership + CSRF)"]
  G -->|"2. SoD / Maker-Checker"| SVC["Serviços de Domínio (Auth, PAM, Admin, Rewards)"]
  SVC -->|"3. Queries parametrizadas"| DB[("SQLite WAL + Triggers Imutáveis")]
  SVC -->|"4. Append-only SHA-256"| AUD["audit_logs & security_alerts"]
```

**Ativos Críticos Protegidos:**
1. Credenciais e segredos TOTP (`password_hash` Argon2id, `mfa_secret_enc`, `refresh_token_hash`).
2. Sessões ativas e tokens CSRF (`sessions`, `refresh_token_history`).
3. Integridade da matriz RBAC/ABAC e aprovações Maker-Checker (`role_permissions`, `approval_requests`).
4. Imutabilidade de `ledger_entries` confirmados, `game_rounds` e `audit_logs`.
5. Isolamento entre créditos virtuais (`virtual_wallets`) e pontos não conversíveis (`reward_wallets`).

---

## 2. Análise STRIDE

| Categoria | Ameaça | Controle Implementado | Evidência |
| :--- | :--- | :--- | :--- |
| **S — Spoofing** | Roubo de sessão, força bruta, session fixation, replay TOTP | Cookies `HttpOnly` + `SameSite`, Argon2id + rate limit `429`, nova `session.id` no login/cadastro, `mfa_last_step` anti-replay | `argon2.ts`, `rate-limit.ts`, `totp.ts`, `auth-service.ts` |
| **T — Tampering** | Mass assignment, alteração de saldo/rodadas/auditoria, SQLi | Schemas Zod `.strict()`, SQL parametrizado + allowlist de ordenação, triggers SQLite bloqueando `UPDATE`/`DELETE` em `ledger_entries`, `game_rounds` e `audit_logs`, hash chain SHA-256 | `schema.ts`, `audit.ts`, `admin-service.ts` |
| **R — Repudiation** | Operador negar suspensão, alteração de papel ou concessão | `audit_logs` encadeado com `prev_hash`/`entry_hash`, `justification` obrigatória em aprovações, registro de `actor_id`, `session_id` e `ip_hash` | `audit.ts`, `maker-checker-service.ts` |
| **I — Information Disclosure** | BOLA/IDOR entre jogadores, enumeração de e-mail em reset, vazamento de hash/PII | Verificação de `resourceOwnerId`, resposta uniforme no `password-reset/request`, redação automática em `audit_logs`, bloqueio de documentos pessoais reais | `guard.ts`, `sanitize.ts`, `auth-service.ts` |
| **D — Denial of Service** | Credential stuffing / flood de login ou geração excessiva de tokens | Rate limit com janela deslizante e lockout progressivo em `rate_limit_buckets` + `429 Retry-After` | `rate-limit.ts` |
| **E — Elevation of Privilege** | `PLAYER` acessar `/api/v1/admin/*`, autoaprovação Maker-Checker, JWT antigo após rebaixamento | `authorizeRequest` lê `role` e `status` vivos do DB; `canActAsChecker` bloqueia `checker_id === maker_id`; `role` bloqueado em schemas públicos | `guard.ts`, `rbac.ts`, `maker-checker-service.ts` |

---

## 3. Mapeamento dos 12 Vetores Obrigatórios & Controles Verificados

| # | Vetor de Ataque | Mecanismo de Defesa | Cobertura Automatizada |
| :---: | :--- | :--- | :--- |
| 1 | **Broken Access Control** | Default-deny em `role_permissions`; `authorizeRequest` obrigatório em todo Route Handler | `tests/integration/security.test.ts` |
| 2 | **IDOR / BOLA** | Checagem explícita `resourceOwnerId === actor.id` em perfil, sessões, carteira, transações, rodadas, privacidade e limites; alerta `BOLA_IDOR_ATTEMPT` | `tests/integration/security.test.ts` |
| 3 | **Escalada de Privilégios** | Bloqueio de `role` em cadastro/perfil; hierarquia `actorLevel >= targetLevel`; SoD `checker_id !== maker_id`; revalidação de `user.role` no DB | `tests/integration/security.test.ts` |
| 4 | **Session Fixation** | Cookie pré-existente ignorado/descartado no login e registro; emissão de novo `sid`, `family_id`, `jti` e `csrf_token` | `tests/integration/security.test.ts` |
| 5 | **CSRF** | Token CSRF aleatório vinculado à sessão em header `x-csrf-token` + verificação de `Origin`/`Referer` em toda mutação autenticada | `tests/integration/security.test.ts` |
| 6 | **XSS** | CSP restritiva (`default-src 'self'; object-src 'none'; frame-ancestors 'none'`), `X-Content-Type-Options: nosniff`, cookies `HttpOnly`, sanitização de entrada | `tests/integration/security.test.ts` + E2E |
| 7 | **SQL Injection** | Consultas 100% parametrizadas (`StatementSync`) e allowlist fechada para colunas de ordenação (`sortBy`/`sortDir`) | `tests/integration/security.test.ts` |
| 8 | **Mass Assignment** | Zod `.strict()` rejeita campos não declarados (`role`, `status`, `availableCredits`, `riskScore`) com `400 VALIDATION_ERROR` | `tests/integration/security.test.ts` |
| 9 | **Brute Force** | `rate_limit_buckets` bloqueia após `brute_force_max_attempts` falhas com `429` + `Retry-After` + alerta `BRUTE_FORCE_DETECTED` | `tests/integration/security.test.ts` |
| 10 | **Revogação de Tokens & RTR** | Logout/revogação marca `sessions.revoked_at`; reuso de refresh token consumido revoga toda a `family_id` e emite alerta `CRITICAL` | `tests/integration/security.test.ts` |
| 11 | **Redefinição Não Autorizada de Senha** | Token SHA-256 aleatório com TTL 15 min, uso único, resposta pública constante (sem vazar token) e revogação de todas as sessões após redefinição | `tests/integration/security.test.ts` |
| 12 | **Acesso Admin por Usuário Comum** | `PLAYER` bloqueado em todos os endpoints `/api/v1/admin/*` (`403`) e redirecionado fora de `/backoffice/*`, gerando alerta e trilha de auditoria | `tests/integration/security.test.ts` + E2E |

---

## 4. Ameaças Específicas de Domínio (iGaming & Rewards)

- **Duplicidade de Recompensas:** prevenida por `idempotency_key UNIQUE` + chave composta `UNIQUE(user_id, campaign_id, rule_version, grant_period_key)` + transação SQLite imediata.
- **Conversão Monetária Indevida:** `reward_catalog.monetary_value` possui `CHECK (monetary_value = 0)`, tabelas de rewards não possuem foreign keys ou mutação sobre `virtual_wallets`, e `POST /api/v1/rewards/convert` responde `403 REWARDS_NON_CONVERTIBLE`.
- **Targeting Antiético / Recuperação de Perdas:** campanhas criadas `INACTIVE` por padrão; ativação requer Maker-Checker; regras passam por validação léxica/estrutural anti-loss-chasing (`ETHICAL_GUARDRAIL_VIOLATION`); contas em autoexclusão ou risco elevado são bloqueadas na elegibilidade.
