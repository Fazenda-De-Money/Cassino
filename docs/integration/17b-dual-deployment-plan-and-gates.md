# Plano de Homologação Dual (Player + Backoffice) e Gates — Missão 17B (T2)

- **Projeto alvo no CAIS (não criado ainda devido ao gate):** `core-zero` · **Ambiente alvo:** `private-staging`.
- **Política:** `PRIVATE_STAGING_ONLY=TRUE` · `SYNTHETIC_DATA_ONLY=TRUE` · `REAL_MONEY_ENABLED=FALSE` · `PUBLIC_ACCESS_ENABLED=FALSE`.

---

## 1. Plano Exato dos Dois Deployments Independentes

| Dimensão | Deployment 01: `core-zero-player-staging` | Deployment 02: `core-zero-backoffice-staging` |
|---|---|---|
| **Worktree / Código** | T3 `apps/player` + SDK/contratos V1 + identidade Esmeralda + Touro Obsidiana | T3 `apps/backoffice` (PAM / Admin / Auditoria) |
| **Dockerfile / Build** | Dockerfile multi-stage próprio (`output: "standalone"`, UID não-root, `/api/health`) — **PENDENTE no T3** | Dockerfile multi-stage próprio (`node:sqlite` + `standalone` ou server dedicado, UID não-root) — **PENDENTE no T3** |
| **Endereço Privado** | `player.<dominio-autorizado>` (ex.: via subdomínio de 1º nível em `in100tiva.com` após aprovação) | `admin.<dominio-autorizado>` (isolado do subdomínio Player, após aprovação) |
| **Proteção de Acesso Privado** | Cloudflare Access obrigatório (convidados autorizados; atualmente `cf_access_aud=null`) | Cloudflare Access + **MFA TOTP obrigatório** + RBAC interno CORE_ZERO (nunca confundir com RBAC do CAIS) |
| **Cookies / Sessões / CSRF** | Cookies host-only próprios do Player; proibido acessar rotas/sessão admin | Cookies host-only independentes, CSRF, rotação/revogação de sessões, log administrativo |
| **Redes Docker Privadas** | `cz_edge_player` + `cz_app_internal` (sem rede `cz_data_private` direta) | `cz_edge_admin` + `cz_app_internal` (sem rede `cz_data_private` direta) |
| **Acesso a Dados / Bancos** | BFF SSR -> `financial-core:8080`, `game-engine:8081`, `sim-report:8181`, `backoffice-pam:3000` | BFF SSR -> `financial-core:8080`, `game-engine:8081`, `payments-sim:8082` + SQLite PAM (`cz_pam_sqlite`) |
| **Segredos / Bundle** | Zero segredo em `NEXT_PUBLIC_*`; `REAL_MONEY_ENABLED=false`; zero dados admin no bundle | Credenciais admin em `NativeVault`/KeyHybrid apenas server-side; nunca compartilhadas no Player |
| **Ciclo de Deploy** | Independente: atualizar `core-zero-player-staging` **nunca** reinicializa nem remove PostgreSQL/Redis | Independente: atualizar `core-zero-backoffice-staging` **nunca** altera volumes/roles do banco |

### Infraestrutura Compartilhada Isolada (Alternativa B + Pacote T1 `15A.3`)

- **Pacote validado:** `core-zero-db-cais-ready.tar.gz` (`SHA-256 = bdcfd60c829766f9a4e0640c296079351d18a0ad969b3173e1d365df0097a905`) validado localmente em PostgreSQL `17.12` (`9` migrations, `8` roles `cz_fc_*`, `12/12 FORCE RLS`, `48` policies, `6/6` `rls-portable-matrix.sql`, `10/10` `V01..V10`, backup `-Fc` + `--roles-only` + restore).
- **Segredos próprios de homologação:** proibido reutilizar senhas/hashes de `:5438`; gerar credenciais inéditas via cofre CAIS (`NativeVault`/KeyHybrid) no momento em que os gates liberarem o provisionamento.

---

## 2. Matriz dos 11 Gates de Instalação (`make staging-gates-review`)

| Gate | Status Real | Evidência / Motivo |
|---|---|---|
| `TOKEN_AUTHENTICATION` | `PASS` | `/api/auth/me` HTTP `200`, TLSv1.3 verificado (requer rotação do token colado no chat) |
| `CAIS_COMPATIBILITY` | `PASS` | `cais v0.1.0` compatível via Alternativa B (`wire_to_app()` e `connect_database` bloqueados) |
| `MCP_CONNECTION` | `PASS` | `cais-mcp-bridge.py` + `initialize` + `tools/list` (`16` tools) + chamadas read-only `OK` |
| `REST_API_COMPATIBILITY` | `PASS` | Endpoints REST `/api/*` e `/healthz` confirmados no servidor real |
| `T1_PORTABLE_PACKAGE` | `PASS` | `core-zero-db-cais-ready.tar.gz` (`15A.3`) validado integralmente |
| `RLS_VALIDATION` | `PASS` | `12/12 FORCE RLS`, `48` policies, `6/6` matriz portátil, A/B e `SET LOCAL` validados |
| `SDK_INTEGRITY` | `BLOCKED_SDK_020_HASH_DRIFT` | `6fa3bac` alterou 12 arquivos (`+686/-15`, Plinko/Limbo) gerando `237eb2c6...` vs esperado `4a07e680...`; **não equivalentes** |
| `HISTORICAL_SECRET_BLOCKER` | `BLOCKED_HISTORICAL_SECRET` | `15` achados `generic-api-key` no histórico Git (`4` secrets de teste, `3` `idempotencyKey`, `8` fixtures/constantes `slots-*`); `0` em `deploy/cais/` |
| `DOCKER_RUNTIME` | `BLOCKED_DOCKER_DAEMON_UNAVAILABLE` | `docker`, `podman` e `nerdctl` ausentes neste host; builds/redes Compose não testados em daemon |
| `PRIVATE_ACCESS` | `BLOCKED_CF_ACCESS_UNCONFIGURED` | `cf_access_aud = null` e `cf_access_team_domain = null` no `/api/settings` do CAIS |
| `LICENSE_VALIDATION` | `PENDING_T4_ASSET_AUDIT` | Aguardando validação formal dos assets visuais/proprietários em T4 |

**Veredito automático (`Seção 18`):** **`STOP_REMOTE_MUTATIONS`**.

---

## 3. Aprovações Adicionais Requeridas & Handoffs

### Recursos que Exigem Aprovação Explícita do Proprietário
1. **Rotação do token CAIS** exposto no prompt + habilitação de **TOTP (`2FA`)** na conta CAIS (`id=2`).
2. **Definição e autorização de DNS/domínios privados** (`player.<domínio>` e `admin.<domínio>` em `in100tiva.com`) + configuração de **Cloudflare Access** (`cf_access_team_domain`, `cf_access_aud`, lista de e-mails convidados).
3. **Resolução formal de `BLOCKED_HISTORICAL_SECRET`** (15 achados históricos) e **`SDK_020_HASH_DRIFT`** (decisão sobre `0.2.0` vs `0.2.1` com T2/T3).
4. **Execução em host com Docker 28+** para validar runtime de redes (`cz_*`), volumes, Dockerfiles T1/T2/T3/T4 e `compose.staging.yml`.

### Handoffs Atualizados (17B)
- **Terminal 1:** pacote `15A.3` validado com `PASS` por T2; manter `migrate` disponível como imagem/binário separado para `db-migrate` e avaliar PITR quando homologação exigir RPO < 24h.
- **Terminal 3:** criar Dockerfiles multi-stage independentes + `output: "standalone"` para `apps/player` (`core-zero-player-staging`) e `apps/backoffice` (`core-zero-backoffice-staging`), e alinhar tratamento do SDK `consumer-lab` após resolução do drift `4a07e680` vs `237eb2c6`.
- **Terminal 4:** emitir atestado formal de licença dos assets Esmeralda/Touro Obsidiana (`LICENSE_VALIDATION`) e ajustar `Dockerfile.payments` para build reproduzível multi-stage na rede `cz_app_internal`.
