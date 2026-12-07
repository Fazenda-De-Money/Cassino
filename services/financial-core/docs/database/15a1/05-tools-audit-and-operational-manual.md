# Auditoria de Ferramentas, Manual Operacional e Limitações — Missão 15A.1

---

## 1. Auditoria de Repositórios e Ferramentas Avaliadas

| Repositório / Projeto | Licença | Versão / Estado no Host | Avaliação & Decisão |
|---|---|---|---|
| `postgres/postgres` | PostgreSQL | `17.12` (`conda:postgresql@17.12`) | **Adotado** — motor principal nativo + `pg_stat_statements`, `pg_dump`, `pg_restore`. |
| `jackc/pgx` | MIT | `v5.13.0` (`go.mod`) | **Adotado** — driver e `pgxpool` nativo com `SET LOCAL` e TLS `verify-full`. |
| `golang-migrate/migrate` | MIT | Não instalado (CLI); pattern `.up/.down` em `migrations/embed.go` | **Substituído por solução nativa Go** (`embed.go` + `cmd/migrate` com lock + SHA-256 + dry-run). Evita dependência redundante. |
| `theory/pgtap` | PostgreSQL | Não instalado no pacote Conda local | **Substituído por `go test -race` + `scripts/db/test-rls.sh`** contra PG 17 real com roles reais (`A01..A20`). |
| `sbdchd/squawk` | GPL-3.0 | Não instalado | **Substituído por lint SQL estático** em `scripts/db/migrate-check.sh` (sem incompatibilidade GPL). |
| `pgbackrest/pgbackrest` | MIT | Não instalado | **Opcional futuro** — backup lógico `pg_dump -Fc` + SHA-256 cobre o laboratório local sem daemon extra. |
| `pgaudit/pgaudit` | PostgreSQL | Não presente no Conda PG 17 local | **Mitigado** via `public.audit_events` + `log_connections`, `log_disconnections`, `log_min_duration_statement=200`. |
| `pgbouncer/pgbouncer` | ISC | Não instalado | **Opcional futuro** — `pgxpool` já cobre o pool e passou no teste `MaxConns=1` sem vazamento. |
| `pganalyze/pg_query_go` | BSD-3-Clause | Não adicionado | **Dispensado** no momento; `sqlc` + AST Go nativo cobrem necessidades atuais. |
| `prometheus-community/postgres_exporter` / `prometheus` / `grafana` | Apache-2.0 / AGPL-3.0 | Não instalados | **Dispensados** por diretriz leve; substituídos por `make db-doctor` + `make db-benchmark` + OTel já existente no Go. |
| `semgrep/semgrep` | LGPL-2.1 | Ausente no `PATH` atual | **Pendente opcional** — regras `.semgrep` existem; SAST coberto nesta execução com `gosec` e `govulncheck`. |
| `gitleaks/gitleaks` | MIT | `8.30.1` (`mise`) | **Adotado** — `0` vazamentos nos commits `22cc223..HEAD` e nos arquivos entregues. |
| `morluto/rea` | Não verificado offline | Não instalado | **Não utilizado** — revisão estrutural executada por `AGENT 06` sobre diffs/código próprio. |

---

## 2. Documentação Oficial PostgreSQL 17 Referenciada

- Row Security Policies: `https://www.postgresql.org/docs/17/ddl-rowsecurity.html`
- `CREATE POLICY`: `https://www.postgresql.org/docs/17/sql-createpolicy.html`
- `CREATE FUNCTION` (`SECURITY INVOKER`, `SET search_path`): `https://www.postgresql.org/docs/17/sql-createfunction.html`
- Backup & Restore (`pg_dump` / `pg_restore`): `https://www.postgresql.org/docs/17/backup.html`
- Continuous Archiving & PITR: `https://www.postgresql.org/docs/17/continuous-archiving.html`
- Database Roles & Privileges: `https://www.postgresql.org/docs/17/user-manag.html`
- Client Authentication (`scram-sha-256`, `pg_hba.conf`, TLS): `https://www.postgresql.org/docs/17/client-authentication.html`

---

## 3. Manual Operacional (`make db-*` & `systemd --user`)

```bash
cd /home/curto-circuito/Documentos/DEV/core-zero-t01-nextgen

make db-bootstrap     # Executa as 9 etapas (PRE_FLIGHT -> HEALTH_CHECK) de forma idempotente
make db-status        # Estado da instância 15A.1 (127.0.0.1:5438)
make db-health        # Valida TLS verify-full, fsync/synchronous_commit, pg_stat_statements e roles
make db-migrate       # Aplica migrations via cz_fc_migrator com verify-full
make db-migrate-check # Lint SQL + dry-run + verificação de checksums SHA-256
make db-audit         # Auditoria somente leitura V01..V11 (gera security-audit.json)
make db-test          # Suite Go -race (TestHardened* + TestNativePG*) + SQL TLS + rls-matrix.json
make db-backup        # Backup lógico pg_dump -Fc + roles + SHA-256 + rotação
make db-restore-test  # Restaura em banco descartável isolado e valida 12 FORCE RLS / 48 policies
make db-benchmark     # EXPLAIN (ANALYZE, BUFFERS) + pg_stat_statements + cache hit
make db-doctor        # Diagnóstico consolidado (DB, conexões, disco, CPU/RAM, backup/audit)
```

### Automação `systemd --user`
- Instalação segura (verifica conflito de porta/PID antes): `./scripts/db/systemd/install-user-units.sh --apply`
- Unidades ativas: `core-zero-pg-15a1.service` (`Restart=on-failure`, `PIDFile`), `core-zero-pg-15a1-backup.timer` e `core-zero-pg-15a1-audit.timer` (`OnCalendar=daily`, `Persistent=true`).
- **Recuperação em caso de falha:** parar manualmente via `systemctl --user stop core-zero-pg-15a1.service`, inspecionar `.runtime-nextgen/pgdata-15a1/logs/postgres.log` e `journalctl --user -u core-zero-pg-15a1.service -n 50`, e reiniciar ou restaurar do último dump validado em `.runtime-nextgen/pgdata-15a1/backups/latest.dump`.

---

## 4. Limitações Conhecidas e Aviso de Não-Operação Comercial

- **Persistência pós-logout (`Linger=no`):** `loginctl show-user "$USER" -p Linger` retornou `Linger=no` no host atual; unidades `systemd --user` permanecem ativas durante a sessão do usuário e exigem `loginctl enable-linger "$USER"` (ação administrativa do dono da máquina) para sobrevivência a logoff completo sem sessão gráfica.
- **`security-lab/tests` (05B) × `:5435`:** os testes externos de `security-lab/tests` esperam o laboratório `05B` na porta `:5435`; toda a suíte Go do repositório (`./internal/... ./migrations/... ./cmd/...`) passa 100% com `-race`.
- **Escopo experimental e não comercial:** `REAL_MONEY_ENABLED = FALSE`, dados 100% sintéticos. Este ambiente **não está certificado para operação comercial** sem auditoria independente externa, certificação regulatória e controles operacionais completos de produção.
