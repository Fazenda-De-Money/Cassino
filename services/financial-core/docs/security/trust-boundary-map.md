# Mapa de Fronteiras de Confiança e Auditoria Somente Leitura das APIs (`CORE_ZERO` — Missão `05B`)

- **Baseline verificado:** Portas em escuta inspecionadas via `ss -tlnp` + leitura direta de código dos repositórios locais (nenhum serviço estável alterado).

## 1. Inventário de Serviços, Portas e Lacunas de Isolamento

| Componente | Porta / Estado Real | Banco / Auth Atual | Estado | Lacuna de Fronteira / Isolamento Confirmada |
| --- | --- | --- | --- | --- |
| **Player Frontend (`T3`/`T4`)** | `:3002` (BFF), `:3302` (`04A`), `:3304` (`04B`) | Cookies `czp_*` via `pam-proxy.ts` | Ativo | Roda em `127.0.0.1` junto de `:3000`; RFC 6265 ignora porta e compartilha namespace de cookies no mesmo host |
| **Backoffice Admin (`T3`)** | `:3000` (`apps/backoffice`) | Cookies `igc_*` + `guard.ts` | Parcial | Co-locado no mesmo app Next.js que atende `/player/*` (`proxy.ts:17`); `IGC_ENFORCE_ADMIN_MFA=false` no `.env.example` |
| **PAM (`T3`)** | `:3000` (`igaming-core-pam.db`) | Argon2id + HS256 (`igaming-core-api`) | Parcial | Audiência única `igaming-core-api` (`jwt.ts:16`) para sessões player e admin; `csrf.ts:84` aceita ausência simultânea de `Origin` e `Referer` |
| **Player BFF** | `:3002` (`pam-proxy.ts`) | Rewrite `czp_*` ↔ `igc_*` | Incompleto | Depende de limpeza lexical de cookies por prefixo; sem host dedicado `player.localhost` |
| **Financial Core (`T1`)** | `:8080` ativo / `:8180` nextgen | PG17 + HS256 / API keys | Estável (sem RLS) | Não verifica lista de revogação (`jti`) nem `scopes`; `RoleAdmin` único; `AllowInsecureDev` condicional em `server.go:116` |
| **Game Engine (`T2`)** | `:8081` (offline em `05A`) | HS256 (`jwt.go`) + `AdminKey` | Incompleto | **Risco de confusão de token:** `jwt.go:21` usa `DefaultAudience = "core-zero-financial-core"` (mesma `aud` do Financial Core) |
| **Payment Simulator (`T4`)** | `:8082` ativo | SQLite + token opaco `czs_*` + HMAC step-up | Isolado | Identidade e ledger locais desconectados do PAM quando em `ledgerMode` local; sem vínculo OIDC/PAM central |
| **PostgreSQL 17.12 (`T1`)** | `:5432` ativo (`:5433` nextgen) | Role única `postgres` (superuser) | Sem isolamento DB | `rowsecurity=false` em `10` tabelas; funções trigger sem `SET search_path = ''` |
| **Redis 8 (`T1`)** | `:6379` ativo (`:6380` nextgen) | Loopback sem ACL | Read-through | Corretamente fora do saldo autoritativo, porém sem ACL por serviço/prefixo |
| **Auditoria** | `audit_events` (PG), `audit_logs` (T3/T4 SQLite) | Imutável por trigger local | Fragmentado | Trilha espalhada em 3 armazenamentos sem `correlation_id` unificado entre domínios |

## 2. Diagramas de Fronteiras (`As-Is` vs `To-Be`)

```mermaid
flowchart TD
  subgraph AsIs["Estado Atual (As-Is): Mesmo Host 127.0.0.1 e Audiencias Compartilhadas"]
    BrowserA["Browser 127.0.0.1 (Cookies nao isolam por porta)"] --> P3002["Player BFF :3002 (czp_*)"]
    BrowserA --> A3000["Backoffice + PAM :3000 (/backoffice e /player, igc_*)"]
    P3002 --> A3000
    A3000 -->|"aud: core-zero-financial-core"| FC8080["Financial Core :8080"]
    A3000 -.->|"mesma aud!"| GE8081["Game Engine :8081"]
    FC8080 -->|"role postgres (superuser, sem RLS)"| PG5432["PG17 :5432"]
  end
```

```mermaid
flowchart TD
  subgraph ToBe["Arquitetura Alvo (To-Be): Hosts, Audiencias e Roles Isolados"]
    BrowserP["Browser -> player.localhost"] -->|"Host-only cz_player_*"| PlayerBFF["Player BFF (aud: core-zero-player-bff)"]
    BrowserAd["Browser -> admin.localhost"] -->|"Host-only cz_admin_* + MFA"| AdminApp["Backoffice Admin (aud: core-zero-admin-api)"]
    PlayerBFF -->|"JWT aud: core-zero-financial-core"| FC["Financial Core :8080 (check jti + scopes)"]
    PlayerBFF -->|"JWT aud: core-zero-game-engine"| GE["Game Engine :8081"]
    AdminApp -->|"PAM Admin Context + Reauth"| FC
    FC -->|"cz_ledger_writer + SET LOCAL"| PGRLS["PG17 FORCE RLS (cz_owner dono)"]
    PlayerBFF -->|"cz_app_runtime + SET LOCAL"| PGRLS
  end
```

## 3. Auditoria Somente Leitura dos 13 Vetores de API (Seção 6)

| Vetor Auditado | Achado no Código Lido (`arquivo:linha`) | Status | Mitigação Validada no Lab (`05B`) |
| --- | --- | --- | --- |
| `1. BOLA / IDOR` | Financial Core (`internal/ledger/service.go:1165-1300`) e PAM (`guard.ts:248`) validam `owner_id`; falta defesa no PG | `PARCIAL` | `FORCE RLS` com `owner_id = sec_app.current_actor_id()` + `CanAccessOwner` |
| `2. BFLA` | `server.go:130-137` separa `client`/`payout_service`/`admin`; falta RBAC granular (`SUPPORT`/`AUDITOR`/`OPERATOR`) | `PARCIAL` | Guard server-side por permissão mínima + `requireAdmin` + `aud` dedicada |
| `3. Mass Assignment` | `server.go:670` usa strict JSON; modelos JSON sem `DisallowUnknownFields` explícito em todas rotas externas | `PARCIAL` | `json.NewDecoder` com `DisallowUnknownFields()` rejeitando campos extras |
| `4. Escalada Horizontal` | Mitigada na app em `token.go:39-44`, sem segunda barreira no banco | `PARCIAL` | Dupla barreira App + `FORCE RLS` A vs B |
| `5. Escalada Vertical` | PAM valida `role` e SoD (`rbac.ts:150-175`), mas admin/player compartilham cookie `igc_*` / app `:3000` | `GAP` | Hosts `player.localhost` / `admin.localhost` + `aud` distinta + MFA obrigatória |
| `6. Manipulação de owner_id` | `server.go:280` passa `body.OwnerID` em `POST /v1/wallets`; PAM SQLite não possui trigger `owner_id` imutável | `PARCIAL` | `REVOKE UPDATE (owner_id)` + trigger `guard_immutable_owner` + rejeição no BFF |
| `7. Manipulação de role` | `server.go:190` aceita `role` do JWT já validado; signup público exige força no PAM (`register/route.ts`) | `PARCIAL` | Ignorar `role` do body + alteração somente via `ACCESS_ADMIN` em terceiro (`admin_set_account_role`) |
| `8. Tokens Expirados` | `token.go:181` e `jwt.ts:92` validam `exp` | `PASS` | Rejeição imediata com `401` após `exp` (sem skew permissivo além de `30s`) |
| `9. Tokens Revogados` | PAM checa `sessions.revoked_at` (`guard.ts:83`), mas Financial Core (`token.go:122`) é stateless e não consulta revogação | `GAP` | Denylist de `jti` / sessão ativa consultada antes de autorizar mutação |
| `10. Replay de Solicitações` | PAM protege MFA (`used_mfa_challenges`); chamadas assinadas sem nonce `jti` single-use ficam sujeitas a replay no `exp` | `PARCIAL` | Cache/registro de `jti` e nonce único por ação crítica |
| `11. Idempotência` | `idempotency_keys` (`000001_financial_core_schema.up.sql:100-112`) compara `request_hash` | `PASS` | Conflito de payload na mesma chave retorna `409 Conflict` |
| `12. Vazamento de Credenciais` | `.env.example` limpo; T2/T4 têm loggers redatores; PAM/core precisam sanitizar headers/tokens de erro em BFFs | `PARCIAL` | Logger redatado proibindo `Authorization`, `Cookie`, `X-API-Key` e segredos TOTP |
| `13. Confusão entre Tokens de Serviços` | **Confirmado:** `core-zero-t02-game-engine/internal/auth/jwt.go:21` reutiliza `aud="core-zero-financial-core"` | `GAP` | Audiência exclusiva por serviço (`core-zero-financial-core`, `core-zero-game-engine`, `core-zero-admin-api`, `core-zero-player-bff`) |

## 4. Integridade do Financial Core (`:8080` / `:8180`)

1. **Saldo disponível vs reservado:** `wallets.posted_balance` é coluna gerada (`available_balance + reserved_balance`), com checks `reserved_balance >= 0` e `available_balance >= 0` para `PLAYER`.
2. **Histórico, compensação e reconciliação:** `ledger_transactions` e `ledger_entries` são imutáveis por trigger (`forbid_mutation`), estornos ocorrem apenas via `REVERSAL` (`reversed_transaction_id` único), e `reconciliation_runs` audita `SUM(DEBIT) = SUM(CREDIT)`.
3. **Limites preservados:** `FCRED` permanece fictício e não conversível; Redis nunca atua como fonte autoritativa de saldo.
