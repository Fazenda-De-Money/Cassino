# Matriz de Permissões & Segregação de Funções — `IGAMING_CORE` (PAM & Back-Office)

## 1. Catálogo de Papéis (Menor Privilégio)

| Papel | Nível | Escopo Principal | Acesso ao Back-Office |
| :--- | :---: | :--- | :---: |
| `PLAYER` | 10 | Portal próprio (`/player`), perfil, sessões próprias, carteira/rodadas read-only, privacidade, limites e autoexclusão | Não |
| `SUPPORT` | 20 | Consulta de usuários, sessões e verificação de atendimento; abertura de solicitações Maker-Checker de suspensão básica | Sim (leitura + suporte) |
| `FINANCIAL_ANALYST` | 20 | Consulta read-only de carteiras virtuais, transações, rodadas e relatórios de reconciliação | Sim (financeiro read-only) |
| `SECURITY_ANALYST` | 30 | Monitoramento/revogação de sessões suspeitas, triagem de alertas de segurança, auditoria e verificação de hash chain | Sim (segurança) |
| `COMPLIANCE` | 40 | Revisão de verificações simuladas (KYC/Idade/Elegibilidade/Risco), auditoria, relatórios, aprovações de compliance e rewards | Sim (compliance/rewards) |
| `ADMIN` | 50 | Operação ampla do back-office, gestão de usuários/campanhas e papel de Maker/Checker (sem autoaprovação) | Sim (administrativo) |
| `SUPER_ADMIN` | 60 | Gestão de matriz de permissões, configurações do ambiente experimental e atribuição de papéis elevados (sujeito a Maker-Checker e imutabilidade) | Sim (governança) |

---

## 2. Matriz Papel × Permissão

Legenda: **S** = Permitido · **MC** = Permitido via fluxo Maker-Checker (exige justificativa + 2º aprovador distinto) · **—** = Negado (`403 Forbidden`).

| Permissão | `PLAYER` | `SUPPORT` | `FINANCIAL_ANALYST` | `SECURITY_ANALYST` | `COMPLIANCE` | `ADMIN` | `SUPER_ADMIN` |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `pam:self:read` / `pam:self:write` | S (próprio) | S (próprio) | S (próprio) | S (próprio) | S (próprio) | S (próprio) | S (próprio) |
| `admin:dashboard:read` | — | S | S | S | S | S | S |
| `admin:users:read` | — | S | S | S | S | S | S |
| `admin:users:write` (suspensão/reativação) | — | MC | — | MC | MC | MC | MC |
| `admin:users:role` (alterar papel) | — | — | — | — | — | MC | MC |
| `admin:verifications:review` | — | — | — | — | S | S | S |
| `admin:wallets:read` | — | S | S | — | S | S | S |
| `admin:transactions:read` | — | — | S | S | S | S | S |
| `admin:rounds:read` | — | S | S | — | S | S | S |
| `admin:sessions:read` | — | S | — | S | S | S | S |
| `admin:sessions:revoke` | — | S | — | S | — | S | S |
| `admin:alerts:read` | — | — | — | S | S | S | S |
| `admin:alerts:triage` | — | — | — | S | S | S | S |
| `admin:reconciliation:read` | — | — | S | — | S | S | S |
| `admin:audit:read` | — | — | — | S | S | S | S |
| `admin:permissions:read` | — | — | — | — | S | S | S |
| `admin:permissions:write` | — | — | — | — | — | — | MC |
| `admin:approvals:read` | — | S | — | S | S | S | S |
| `admin:approvals:decide` (Checker) | — | — | — | S (segurança) | S (compliance/rewards) | S | S |
| `admin:settings:read` | — | — | — | S | S | S | S |
| `admin:settings:write` | — | — | — | — | — | MC | MC |
| `admin:rewards:read` | — | S | S | — | S | S | S |
| `admin:rewards:write` (catálogo/regras/campanhas) | — | — | — | — | MC (campanha) | S/MC | S/MC |
| `admin:rewards:grant` | — | — | — | — | MC | MC | MC |
| `admin:rewards:revoke` | — | — | — | — | MC | MC | MC |

---

## 3. Regras de Contexto (ABAC) & Propriedade (BOLA)

Toda requisição protegida passa por **6 verificações sequenciais obrigatórias no backend** (`authorizeRequest` em `src/lib/security/guard.ts`):
1. **Identidade autenticada:** JWT `igc_access` assinado com `HS256` (`exp` curto, `iss`, `aud`, `jti`, `sid`, `sub`).
2. **Sessão válida no banco:** `sessions.id = payload.sid`, `revoked_at IS NULL`, `expires_at > now`, `idle_expires_at > now` e `access_jti === payload.jti`.
3. **Estado ativo do usuário:** `users.status === 'ACTIVE'` lido diretamente do banco (contas `SELF_EXCLUDED`, `VOLUNTARY_SUSPENDED`, `SUSPENDED_ADMIN` ou `CLOSED` são bloqueadas imediatamente mesmo com token ainda não expirado).
4. **Permissão específica no banco:** consulta `role_permissions` usando `user.role` vivo do banco (ignora `role` declarada no JWT após downgrade).
5. **Escopo de acesso:**
   - Endpoints `/api/v1/admin/*` bloqueiam `PLAYER` com `403` e registram alerta `UNAUTHORIZED_ADMIN_ACCESS` + auditoria `DENIED`.
   - Quando `admin_require_mfa = true` ou o usuário possui MFA habilitado para ações sensíveis, exige `session.mfa_verified === 1`.
   - Operações sobre outro usuário administrativo exigem hierarquia `actorLevel >= targetLevel` (ex.: `ADMIN` não pode suspender ou rebaixar `SUPER_ADMIN`).
6. **Propriedade do recurso (Object-Level Authorization):** rotas do portal do jogador (`/api/v1/pam/*`) validam `resourceOwnerId === actor.id`; qualquer divergência retorna `403 BOLA_ACCESS_DENIED` e emite alerta `BOLA_IDOR_ATTEMPT`.

---

## 4. Separação de Funções (Maker-Checker / 4-Eyes)

Operações administrativas de alto impacto exigem justificativa obrigatória (mínimo 10 caracteres) e aprovação por um segundo operador distinto (`checker_id !== maker_id`):

| `action_type` | Papéis que podem solicitar (Maker) | Papéis elegíveis para aprovar (Checker) | Regra SoD |
| :--- | :--- | :--- | :--- |
| `USER_STATUS_CHANGE` | `SUPPORT`, `SECURITY_ANALYST`, `COMPLIANCE`, `ADMIN`, `SUPER_ADMIN` | `COMPLIANCE`, `ADMIN`, `SUPER_ADMIN` | `checker_id !== maker_id` |
| `USER_ROLE_CHANGE` | `ADMIN`, `SUPER_ADMIN` | `ADMIN`, `SUPER_ADMIN` (para `SUPER_ADMIN` exige `SUPER_ADMIN`) | `checker_id !== maker_id` |
| `ROLE_PERMISSION_UPDATE` | `SUPER_ADMIN` | `ADMIN`, `SUPER_ADMIN` | `checker_id !== maker_id` |
| `ENV_SETTINGS_UPDATE` | `ADMIN`, `SUPER_ADMIN` | `ADMIN`, `SUPER_ADMIN` | `checker_id !== maker_id` |
| `REWARD_CAMPAIGN_ACTIVATE` | `ADMIN`, `SUPER_ADMIN` | `COMPLIANCE`, `ADMIN`, `SUPER_ADMIN` | `checker_id !== maker_id` |
| `REWARD_GRANT` | `ADMIN`, `SUPER_ADMIN` | `COMPLIANCE`, `ADMIN`, `SUPER_ADMIN` | `checker_id !== maker_id` |
| `REWARD_REVOKE` | `COMPLIANCE`, `ADMIN`, `SUPER_ADMIN` | `COMPLIANCE`, `ADMIN`, `SUPER_ADMIN` | `checker_id !== maker_id` |

---

## 5. Imutabilidade Inviolável

- **Lançamentos confirmados (`ledger_entries` com `status = 'CONFIRMED'`)** e **rodadas de jogo (`game_rounds`)** são estritamente somente leitura no Back-Office para todos os 7 papéis, inclusive `SUPER_ADMIN`.
- Tentativas via API (`PUT`, `PATCH`, `DELETE` em `/api/v1/admin/transactions/[id]` ou `/api/v1/admin/rounds/[id]`) são bloqueadas com `403 IMMUTABLE_DOMAIN_RECORD`, registradas em `audit_logs` e geram alerta `HIGH`.
- Triggers no SQLite reforçam a invariante diretamente no banco (`RAISE(ABORT, ...)`).
