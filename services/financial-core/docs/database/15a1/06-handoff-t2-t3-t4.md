# Handoff de Integração PostgreSQL Nativo para T2, T3 e T4 — Missão 15A.1

- **Instância de referência (T1):** `127.0.0.1:5438` · Banco `corezero_15a1` · TLS `sslmode=verify-full` · CA local `.runtime-nextgen/pgdata-15a1/certs/ca.crt` · Segredos gerados fora do Git em `.runtime-nextgen/pgdata-15a1/secrets.env` (`chmod 600`).
- **Regra transversal:** nenhum frontend, navegador ou relatório pode receber credenciais, senhas ou strings de conexão PostgreSQL.

---

## 1. Terminal 2 (`core-zero-t02-game-engine`) — Conexão Segura e Migração Gradual de WALs

- **Credenciais e transporte:** consumir exclusivamente via backend Go utilizando TLS estrito (`sslmode=verify-full`, `DB_SSL_ROOT_CERT`), role `NOSUPERUSER NOBYPASSRLS` (nunca `postgres`) e pool limitado (`pgxpool`).
- **Contexto transacional:** sempre abrir transação e invocar `SELECT fc_sec.set_tx_context($1, $2)` (role lógica autorizada + actor ID derivado de JWT validado — issuer/audience/exp/jti) antes de consultar tabelas protegidas por `FORCE RLS`.
- **Itens em memória/WAL a migrar para PostgreSQL em futuras missões T2:**
  - `RoundStore` (`rounds.wal.jsonl`), `SeedWALStore` (`seeds.wal.jsonl`) e `Logger` (`audit.jsonl`) podem receber tabelas dedicadas no schema `simulation` mantendo RNG, `EventBook V1` e contratos congelados intactos.
  - `InMemoryRevocationChecker` deve consultar `public.revoked_tokens` (ou endpoint interno autenticado do Financial Core) garantindo fail-closed.
  - Payloads pesados de simulação (`reports/stats/experiments/*.{csv,jsonl,json}`) permanecem no filesystem, persistindo no PostgreSQL apenas índice, contagens e `sha256`.

---

## 2. Terminal 3 (`core-zero-t03-unified-07c`) — BFF-Only e Substituição de `/tmp`/Memória/SQLite

- **Fronteira estrita:** o Next.js frontend (`apps/player`) comunica-se apenas com Route Handlers `/api/*` (BFF) autenticados por sessão PAM; nenhuma Route Handler de browser deve expor `DATABASE_URL` ou detalhes de erro SQL.
- **Substituição futura dos estados temporários observados em T3:**
  - `/tmp/core-zero-admin-risk-v1.json` (`admin-risk-store.ts`) e `Map`s (`minesSessions`, `crashSessions` em `arcade-round-engine.ts`) -> migrar para schema dedicado com `FORCE RLS` e role operacional restrita via backend.
  - `window.sessionStorage` (`session-bankroll.ts`) -> manter somente para modo demo offline sem login; contas autenticadas devem consultar e debitar/creditar exclusivamente através da API do Financial Core (`wallets`).
  - `apps/backoffice` SQLite (`igaming-core-pam.db`, 24 tabelas) -> planejar migração gradual para schemas `identity`/`backoffice` com `ENABLE + FORCE RLS` e `ALTER DEFAULT PRIVILEGES`.

---

## 3. Terminal 4 (`core-zero-t04-player-mobile`) — Persistência em `presentation.*` Sem Binários

- **Contrato disponível após `migration 000008`:**
  - **`presentation.demo_catalog_entries`:** armazena `slug`, `name`, `category`, `description`, `version`, `availability` (`EXPERIMENTAL|AVAILABLE|DISABLED`), `local_route`, `thumbnail_path`, `visual_config`, `asset_version`, `provenance`, `license_status`, `a11y_config` e trava estrutural `is_catalog_v1 = FALSE CHECK (is_catalog_v1 = FALSE)`.
  - **`presentation.asset_references`:** armazena `demo_entry_id` (`FK ON DELETE RESTRICT`), `asset_key`, `asset_kind`, `relative_path` (sem `/` inicial e sem `..`), `sha256_hex` (`64` hex), `byte_size > 0`, `asset_version`, `license_name`, `provenance` e `metadata`.
- **Regras preservadas para T4:**
  - Preservar `CATALOG_V1`, `PRESENTATION_V1`, `EventBook V1` e SDK `0.2.0` congelados e separados.
  - Nunca conectar demos visuais/experimentais ao ledger contábil ou RNG.
  - Nunca gravar imagens, vídeos, áudios, spritesheets, texturas, fontes ou modelos 3D (`BYTEA`/Base64) no PostgreSQL — todos os binários permanecem sob `apps/player/public/art/emerald/**` no filesystem local autorizado.
