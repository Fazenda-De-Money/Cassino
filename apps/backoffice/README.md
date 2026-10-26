# IGAMING_CORE — Player Account Management (PAM), Back-Office & Rewards Engine

> Ambiente experimental privado com usuários 100% sintéticos, créditos virtuais sem valor financeiro (`VCR`) e pontos de recompensa não conversíveis (`PTS`).

## 1. Visão Geral & Entregáveis da Missão 03

- **Pesquisa Arquitetural:** [03-player-management.md](../../docs/research/03-player-management.md)
- **Matriz de Permissões & SoD:** [PERMISSION-MATRIX.md](../../docs/pam/PERMISSION-MATRIX.md)
- **Threat Model (STRIDE + 12 Vetores):** [THREAT-MODEL.md](../../docs/pam/THREAT-MODEL.md)
- **Aplicação Full-Stack (Next.js 16 + React 19 + TypeScript + Tailwind CSS v4 + SQLite WAL):** `apps/backoffice/`

## 2. Arquitetura de Segurança & Autorização

1. **Autenticação & Sessão:**
   - Senhas com **Argon2id** (`crypto.argon2Sync` nativo do Node.js 24, formato PHC, comparação em tempo constante e equalização por *dummy hash*).
   - Sessões stateful em SQLite com cookies `HttpOnly` + `SameSite` (`igc_access` HS256 curto + `igc_refresh` com caminho restrito), rotação no login/cadastro (anti *session fixation*) e **Refresh Token Rotation (RTR)** com detecção de reuso que revoga toda a família (`family_id`) e dispara alerta `CRITICAL`.
   - **MFA TOTP RFC 6238** com proteção anti-replay (`mfa_last_step`).
   - **CSRF:** token aleatório vinculado à sessão (`x-csrf-token`) + validação `Origin`/`Host` em toda mutação autenticada.
2. **Autorização 6-Point Guard (`src/lib/security/guard.ts`):**
   - Valida JWT → sessão ativa no banco (`revoked_at IS NULL`, timeouts idle/absoluto) → usuário `ACTIVE` no banco → permissão granular em `role_permissions` → escopo administrativo/hierarquia/MFA → propriedade do recurso (`resourceOwnerId`, bloqueando IDOR/BOLA).
   - **Nunca** utiliza `service_role` ou bypass para substituir autorização do solicitante.
3. **Maker-Checker (4-Eyes / SoD):**
   - Mudanças de estado/papel de usuários, matriz de permissões, configurações do ambiente, ativação de campanhas, concessão e revogação de recompensas exigem justificativa auditável e aprovação por um segundo operador distinto (`checker_id !== maker_id`).
4. **Imutabilidade & Auditoria:**
   - `audit_logs` é *append-only* com hash chain SHA-256 verificável (`/api/v1/admin/audit/verify`) e redação automática de segredos.
   - `ledger_entries` confirmados (`CONFIRMED`) e `game_rounds` não podem ser alterados ou removidos via API (`403 IMMUTABLE_DOMAIN_RECORD`) nem via SQL (triggers `BEFORE UPDATE`/`BEFORE DELETE`).

## 3. Papéis & Contas Sintéticas de Laboratório

Credencial local de laboratório configurada em runtime via `IGC_LAB_DEFAULT_PASSWORD` (somente contas sintéticas locais, sem exposição de senha em logs/documentação):

| E-mail Sintético | Papel | Estado Inicial |
| :--- | :--- | :--- |
| `player.alpha@lab.igaming.test` | `PLAYER` | `ACTIVE` (1.500 VCR, 250 PTS) |
| `player.beta@lab.igaming.test` | `PLAYER` | `ACTIVE` (900 VCR, KYC pendente) |
| `player.excluded@lab.igaming.test` | `PLAYER` | `SELF_EXCLUDED` (bloqueado) |
| `support@lab.igaming.test` | `SUPPORT` | `ACTIVE` |
| `finance@lab.igaming.test` | `FINANCIAL_ANALYST` | `ACTIVE` |
| `security@lab.igaming.test` | `SECURITY_ANALYST` | `ACTIVE` |
| `compliance@lab.igaming.test` | `COMPLIANCE` | `ACTIVE` |
| `admin.one@lab.igaming.test` | `ADMIN` (Maker) | `ACTIVE` |
| `admin.two@lab.igaming.test` | `ADMIN` (Checker) | `ACTIVE` |
| `superadmin@lab.igaming.test` | `SUPER_ADMIN` | `ACTIVE` |

## 4. Telas Implementadas

- **Autenticação & Cadastro:** `/login`, `/register`, `/recover`
- **Portal do Jogador (PAM):** `/player`, `/player/sessions`, `/player/wallet`, `/player/rounds`, `/player/controls`
- **Back-Office (Telas A–K + Rewards):**
  - A. `/backoffice` — Dashboard operacional
  - B. `/backoffice/users` — Gerenciamento de usuários & verificações simuladas
  - C. `/backoffice/wallets` — Consulta de carteiras virtuais
  - D. `/backoffice/transactions` — Histórico de transações (imutável)
  - E. `/backoffice/rounds` — Histórico de rodadas (imutável)
  - F. `/backoffice/sessions` — Monitoramento e revogação de sessões
  - G. `/backoffice/security-alerts` — Alertas de segurança e triagem
  - H. `/backoffice/reconciliation` — Relatórios de reconciliação
  - I. `/backoffice/audit` — Trilhas de auditoria + verificador de hash chain
  - J. `/backoffice/permissions` — Matriz RBAC & fila Maker-Checker
  - K. `/backoffice/settings` — Configurações do ambiente experimental
  - Rewards Engine: `/backoffice/rewards`

## 5. Como Executar e Testar

Requisitos: **Node.js 24+** e **pnpm** (sem Docker ou PostgreSQL externo).

```bash
cd apps/backoffice
pnpm install
pnpm typecheck
pnpm lint
pnpm test          # Testes unitários, contrato Financial Core e segurança (42 testes)
pnpm build         # Build de produção Next.js
pnpm test:e2e      # Testes E2E Playwright contra servidor compilado
pnpm dev           # Desenvolvimento local exclusivo em http://127.0.0.1:3000
pnpm start         # Produção local exclusiva em http://127.0.0.1:3000
```

## 6. Integração BFF Financial Core (Missão 06B)

Consulte [06b-integration-report.md](../../docs/pam/06b-integration-report.md), [06b-performance-report.md](../../docs/pam/06b-performance-report.md) e [06b-security-audit.md](../../docs/pam/06b-security-audit.md).
Configuração apenas server-side (nunca usar `NEXT_PUBLIC_*`): `FINANCIAL_CORE_BASE_URL`, `FINANCIAL_CORE_CLIENT_API_KEY`, `FINANCIAL_CORE_ADMIN_API_KEY`, `FINANCIAL_CORE_TIMEOUT_MS`, `FINANCIAL_CORE_MAX_RETRIES`.
