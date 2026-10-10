# Arquitetura de Homologação Privada, Matrizes e Handoffs — Missão 16B (T2)

- **Plataforma:** CAIS (`b4347ad77a73b8fc48ed398637273ee3837b2fef`, Alfa) + **Alternativa B** (PostgreSQL 17 dedicado em Compose privado).
- **Flags:** `REAL_MONEY_ENABLED=FALSE` · `SYNTHETIC_DATA_ONLY=TRUE` · `PUBLIC_ACCESS_ENABLED=FALSE` · `EXECUTE_REMOTE_DEPLOYMENT=FALSE` · `SUPABASE_ENABLED=FALSE` · `NEON_CLOUD_ENABLED=FALSE`.

---

## 1. Topologia de Redes e Isolamento

```text
[127.0.0.1:3002] --> player (cz_edge_player) --+--> sim-report:8181   (cz_app_internal)
                                               +--> game-engine:8081  (cz_app_internal) --+
                                               +--> financial-core:8080                   |
[127.0.0.1:3000] --> backoffice-pam (cz_edge_admin) ---------------------------------------+
                                                    payments-sim:8082 (cz_app_internal) --+
                                                                                          v
  (SEM PORTA PUBLICA)  postgres:5432 + redis:6379 + db-migrate <====[cz_data_private]==== financial-core:8080
```

- **Isolamento obrigatório:** `cz_data_private` (`internal: true`) e `cz_app_internal` (`internal: true`) isolam PostgreSQL `5432`, Redis `6379` e APIs internas sem publicação no host nem `expose_public=true`.
- **Player vs Admin:** `player` fica apenas em `cz_edge_player` e `backoffice-pam` apenas em `cz_edge_admin` (sem ligação direta de nenhum deles ao `postgres`/`redis`).
- **CAIS `render_override_yaml()`:** manter `postgres` e `redis` no Compose sem domínio público para impedir conexão automática na rede `cais-internal` do proxy.

---

## 2. Matriz de Serviços, Portas e Dockerfiles

| Serviço | Stack / Origem | Rede(s) | Porta Interna | Porta Host (Lab Privado) | Usuário Runtime | Health / Readiness |
|---|---|---|---|---|---|---|
| `postgres` | `postgres:17-alpine` (T1 `15A.1`) | `cz_data_private` | `5432` | **NENHUMA (proibida)** | `postgres` (daemon apenas) | `pg_isready` |
| `redis` | `redis:7-alpine` | `cz_data_private` | `6379` | **NENHUMA (proibida)** | `redis` | `redis-cli ping` |
| `db-migrate` | T1 `cmd/migrate` (`profile: migrate`) | `cz_data_private` | — | — | one-shot (`cz_fc_migrator`) | exit code `0` |
| `financial-core` | Go 1.26 (T1 `Dockerfile`) | `cz_data_private`, `cz_app_internal`, `cz_edge_*` | `8080` (`HTTP_ADDR=:8080`) | **NENHUMA** | `corezero` (sem root) | `/readyz` |
| `game-engine` | Go 1.26 (T2 `Dockerfile.game-engine`) | `cz_app_internal`, `cz_edge_*` | `8081` (`HTTP_ADDR=:8081`) | **NENHUMA** | UID `10001` (sem root, `read_only`) | `/healthz`, `/readyz` |
| `sim-report` | Go 1.26 (T2 `Dockerfile.sim-report`) | `cz_app_internal`, `cz_edge_player` | `8181` (`SIM_REPORT_ADDR=:8181`) | **NENHUMA** | UID `10001` (sem root, `read_only`) | `/healthz`, `/readyz` |
| `payments-sim` | Node 24 (`T4 Dockerfile.payments`) | `cz_app_internal` | `8082` | **NENHUMA** | `node` (sem root, `read_only`) | `/health` |
| `backoffice-pam` | Next.js (T3 `apps/backoffice`) | `cz_edge_admin` | `3000` | `127.0.0.1:3000` | não-root (requer Dockerfile) | `/` |
| `player` | Next.js (T3 `apps/player`) | `cz_edge_player` | `3002` | `127.0.0.1:3002` | não-root (requer Dockerfile) | `/` |

### Auditoria dos Dockerfiles por Componente

- **T2 (`game-engine`, `sim-report`):** criados nesta missão (`Dockerfile.game-engine`, `Dockerfile.sim-report` + `.dockerignore`), multi-stage `golang:1.26-alpine` -> `alpine:3.21`, `CGO_ENABLED=0`, UID `10001`, `STOPSIGNAL SIGTERM`, `/healthz` e `/readyz`, `0` achados no `trivy config`.
- **T1 (`core-zero-t01-nextgen/Dockerfile`):** já existe, multi-stage `golang:1.26-alpine` -> `alpine:3.21`, usuário `corezero`, `EXPOSED 8080`. Recomenda-se copiar/incluir binário `migrate` na imagem para `db-migrate`.
- **T4 (`core-zero-t04-payments/infra/Dockerfile.payments`):** existe (`node:24-alpine`, `USER node`), porém faz `npm install` + `COPY .` sem multi-stage (recomendado refinar no T4 para multi-stage com `npm ci`).
- **T3 (`apps/player`, `apps/backoffice`):** **não possuem Dockerfile próprio nem `output: "standalone"`** em `next.config.ts` (`apps/backoffice` usa `serverExternalPackages: ["node:sqlite"]`). Sem `Dockerfile` próprio, o `buildplan.rs` do CAIS cai no fallback `next start`.

---

## 3. Variáveis Reais por Serviço (Sem Fallback Silencioso para `:8080`)

| Serviço | Variáveis Confirmadas no Código Real | Observação Crítica |
|---|---|---|
| **T1 Financial Core** | `DATABASE_URL` (`cz_fc_runtime`), `MIGRATION_DATABASE_URL` (`cz_fc_migrator`), `REDIS_ADDR` (não `REDIS_URL`), `HTTP_ADDR`, `CORE_ZERO_SKIP_MIGRATIONS=true`, `CORE_ZERO_REQUIRE_HARDENED_DB_ROLE=true`, `CORE_ZERO_ENABLE_REVOCATION_STORE=true`, `CORE_ZERO_TOKEN_{SECRET,ISSUER,AUDIENCE}`, `DB_SSL_ROOT_CERT` | `cmd/core-zero` lê `REDIS_ADDR` (`redis:6379`). **Proibido `wire_to_app()`**. |
| **T2 Game Engine** | `HTTP_ADDR=:8081`, `GAME_ENGINE_ALLOW_PRIVATE_BIND=true`, `DATA_DIR`, `FINANCIAL_CORE_URL=http://financial-core:8080`, `FINANCIAL_CORE_API_KEY`, `FINANCIAL_CORE_PAYOUT_API_KEY`, `GAME_ENGINE_ADMIN_KEY`, `GAME_ENGINE_SEED_WAL_KEY_HEX`, `GAME_ENGINE_TOKEN_{SECRET,ISSUER,AUDIENCE}` | Falha no startup se `FINANCIAL_CORE_URL` estiver ausente (**zero fallback para `:8080`**). |
| **T2 Simservice** | `SIM_REPORT_ADDR=:8181`, `SIM_REPORT_ALLOW_PRIVATE_BIND=true`, `SIM_REPORT_ALLOWED_ORIGINS`, `SIM_REPORTS_DIR`, `SIM_FIXTURES_DIR` | Somente leitura; sem acesso a banco, WAL ou ledger. |
| **T3 Player** | `FINANCIAL_CORE_BASE_URL`, `GAME_ENGINE_BASE_URL`, `SIM_REPORT_BASE_URL`, `PAM_BASE_URL`, `PAYMENT_SIMULATOR_BASE_URL`, `PAM_INTERNAL_BFF_SECRET`, `PLAYER_FORCE_SECURE_COOKIE` | Atenção: `apps/player/src/app/help/page.tsx` e fallbacks de `sim-report-client.ts`/`config.ts` ainda citam `127.0.0.1:8080/8081/8181`. Definir todas no Compose. |
| **T3 Backoffice/PAM** | `FINANCIAL_CORE_BASE_URL`, `GAME_ENGINE_BASE_URL`, `PAYMENT_SIMULATOR_BASE_URL`, `PLAYER_FRONTEND_BASE_URL`, `PAM_INTERNAL_BFF_SECRET`, `IGC_*`, `FINANCIAL_CORE_*` | Nenhum segredo em `NEXT_PUBLIC_*`. |
| **T4 Payments** | `HOST`, `PORT=8082`, `ALLOW_NON_LOOPBACK_IN_LAB`, `LEDGER_MODE=financial_core`, `FINANCIAL_CORE_BASE_URL=http://financial-core:8080`, `DB_PATH` | `infra/docker-compose.private.yml` do T4 usa `http://127.0.0.1:8080`; no stack integrado usar `http://financial-core:8080`. |

---

## 4. Runbook de Migrations Seguras em Deploy Sem Queda (CAIS)

1. Executar backup lógico prévio via T1 (`pg_dump -Fc` + `pg_dumpall --roles-only` + SHA-256).
2. Rodar `docker compose -f deploy/cais/compose.staging.yml --profile migrate run --rm db-migrate` com `MIGRATION_DATABASE_URL` (`cz_fc_migrator`), `CORE_ZERO_REQUIRE_TLS=true`, `CORE_ZERO_FORBID_POSTGRES_ROLE=true` e `-allow-admin-role=false`.
3. **Nunca** habilitar migrations no boot das réplicas (`CORE_ZERO_SKIP_MIGRATIONS=true`).
4. Aplicar padrão **expand/contract**: durante a troca blue/green do CAIS, versão antiga e nova convivem por segundos — adicionar colunas/tabelas compatíveis antes do deploy da app e só remover colunas antigas em release posterior.
5. Rollback de container (`rollback_app`) **não** faz downgrade automático do PostgreSQL; `down.sql` destrutivo é proibido em staging/homologação.

---

## 5. Bloqueios Identificados e Handoffs

### Bloqueios Formais

| Bloqueio | Evidência | Ação Requerida |
|---|---|---|
| `BLOCKED_HISTORICAL_SECRET` | `gitleaks` reportou `15` achados no histórico Git pré-existente (zero em `deploy/cais/` e `Makefile`) | Resolução formal / rotação de credenciais antes de qualquer publicação ou push |
| `DOCKER_DAEMON_UNAVAILABLE` | `docker`, `podman` e `nerdctl` ausentes neste host | Executar `make staging-build` e `docker compose up` em host/VPS com Docker 28+ antes de aprovar containers |
| Pacote T1 `15A.3` | Ainda não emitido em `core-zero-t01-nextgen` | Pré-validação executada com `15A.1`; revalidar com `--package <15A.3.tar.gz>` quando T1 entregar |
| `SDK_020_HASH_DRIFT_IN_BASE_6fa3bac` | Commit base `6fa3bac` (anterior à 16B) regerou `0.2.0.tgz` (`237eb2c6...`) enquanto `verify-sdk-distribution.sh` ainda espera `4a07e680...` | Revisão do mantenedor do commit `6fa3bac` |
| Estágio Alfa CAIS + ausência de instância CAIS ativa | `cais v0.1.0` em desenvolvimento; nenhum servidor CAIS configurado no `kh` | Manter `EXECUTE_REMOTE_DEPLOYMENT=FALSE` até aprovação privada |

### Handoffs

- **Terminal 1 (PG & Financial Core):** emitir pacote portátil `15A.3` com `SHA256SUMS`, incluir binário `./migrate` no `Dockerfile` do T1 para o job `db-migrate`, manter `wire_to_app()` desabilitado e confirmar TLS entre containers na rede `cz_data_private`.
- **Terminal 3 (Player & Backoffice/PAM):** adicionar `output: "standalone"` (ou Dockerfiles multi-stage dedicados sem root), garantir leitura obrigatória de `FINANCIAL_CORE_BASE_URL`, `GAME_ENGINE_BASE_URL`, `SIM_REPORT_BASE_URL`, `PAM_BASE_URL`, `PAYMENT_SIMULATOR_BASE_URL` em SSR/BFF sem fallback silencioso para `127.0.0.1` e manter `NEXT_PUBLIC_*` livre de segredos.
- **Terminal 4 (Payments & Assets):** parametrizar `FINANCIAL_CORE_BASE_URL=http://financial-core:8080` e `ALLOW_NON_LOOPBACK_IN_LAB=true` apenas em rede Docker interna; manter `apps/player/public/art/emerald/**` fora do PostgreSQL e sob checagem de licença antes de staging.
