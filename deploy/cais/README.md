# Homologação Privada CORE_ZERO via CAIS + PostgreSQL 17 Nativo (Terminal 2)

Stack preparada para **Alternativa B**: PostgreSQL 17 dedicado em Docker Compose privado administrado pelo CAIS, sem domínio público no banco/Redis e **sem** uso de `wire_to_app()` ou do superusuário `postgres` como role de runtime.

## Arquivos em `deploy/cais/`

- [`compose.staging.yml`](./compose.staging.yml): topologia privada com 4 redes (`cz_data_private`, `cz_app_internal`, `cz_edge_player`, `cz_edge_admin`), zero portas `5432`/`6379` publicadas, separação Player/Admin e job de migration isolado (`profiles: ["migrate"]`).
- [`compose.test.yml`](./compose.test.yml): override descartável (`tmpfs`, `REAL_MONEY_ENABLED=false`, `SYNTHETIC_DATA_ONLY=true`).
- [`.env.example`](./.env.example): modelo sem segredos alinhado aos nomes reais das variáveis de T1, T2, T3 e T4.
- [`Dockerfile.game-engine`](./Dockerfile.game-engine) e [`Dockerfile.sim-report`](./Dockerfile.sim-report): builds multi-stage sem root (`UID 10001`), `STOPSIGNAL SIGTERM` e `HEALTHCHECK`.
- [`preflight.sh`](./preflight.sh), [`install-t1-db-package.sh`](./install-t1-db-package.sh), [`validate.sh`](./validate.sh): preflight estático, bootstrap/validação PG 17 (9 migrations T1, 8 roles `cz_fc_*`, `12/12 FORCE RLS`, A/B, restart e restore `-Fc` + `--roles-only`) e auditoria completa.

## Comandos Locais (`Makefile`)

```sh
make staging-preflight       # Valida ferramentas, compose, env e regras de segurança
make staging-build           # Compila Go T2 (CGO_ENABLED=0) e Docker build quando daemon presente
make staging-db-check        # Valida pacote T1 em PG 17.12 descartável + RLS + roles + restore
make staging-test            # Executa go test -race, Redis descartável e smoke /healthz /readyz SIGTERM
make staging-security-audit  # security-scan.sh, trivy config, gitleaks (preserva bloqueio histórico)
make staging-backup-test     # Executa ciclo completo dump (-Fc + --roles-only + sha256) e restore
make staging-readiness       # Executa toda a cadeia local em sequência
```

## Regras Críticas no CAIS

1. **Proibido `wire_to_app()` do CAIS no CORE_ZERO:** `src/databases.rs` injeta `DATABASE_URL` com usuário `postgres` (`SUPERUSER`). Configure `MIGRATION_DATABASE_URL` (`cz_fc_migrator`) e `DATABASE_URL` (`cz_fc_runtime`) manualmente no `NativeVault` ou via `KeyHybrid`.
2. **Proibido `src/backups.rs` `--no-owner --no-acl` sem `--roles-only`:** utilize o backup do T1 (`pg_dump -Fc` + `pg_dumpall --roles-only` + SHA-256).
3. **Sem deploy remoto nesta etapa:** `EXECUTE_REMOTE_DEPLOYMENT=FALSE`, `REAL_MONEY_ENABLED=FALSE`, `PUBLIC_ACCESS_ENABLED=FALSE`.
