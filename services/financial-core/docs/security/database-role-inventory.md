# Inventário de Roles PostgreSQL 17, Mecanismos RLS e Referências (`CORE_ZERO` — Missão `05B`)

- **Escopo:** Auditoria de roles, propriedade de tabelas, mecanismos de Row-Level Security (`PostgreSQL 17.12`) e seleção de padrões open-source sem inflar dependências em produção.
- **Estado de preservação:** Nenhuma alteração foi aplicada ao PostgreSQL estável (`127.0.0.1:5432`) nem ao Financial Core (`:8080`).

## 1. Estado Real Verificado nos Bancos Existentes

| Alvo / Banco | Porta / Caminho | Roles / Usuários Verificados | Tabelas e Status de RLS | Lacuna Principal Confirmada |
| --- | --- | --- | --- | --- |
| **PostgreSQL Estável (`corezero`)** | `127.0.0.1:5432` | `postgres` (`rolsuper=t`, `rolbypassrls=t`, `rolcreaterole=t`, `rolcreatedb=t`) | `10` tabelas (`accounts`, `audit_events`, `idempotency_keys`, `ledger_entries`, `ledger_transactions`, `outbox_events`, `reconciliation_runs`, `schema_migrations`, `wallet_reservations`, `wallets`), todas `tableowner=postgres`, `rowsecurity=false` | Ausência de roles `NOSUPERUSER NOBYPASSRLS`; runtime executa como dono/superuser; triggers em `000001_financial_core_schema.up.sql` sem `SET search_path = ''` |
| **PAM / Backoffice SQLite** | `core-zero-t03-backoffice/apps/backoffice/data/igaming-core-pam.db` | Papel lógico em `users.role` (`PLAYER`..`SUPER_ADMIN`) | `users`, `role_permissions`, `sessions`, `refresh_token_history`, `user_privacy_settings`, `user_limits`, `virtual_wallets`, `ledger_entries`, `game_rounds`, `audit_logs`, `approval_requests`, `env_settings` | Banco SQLite único compartilhando identidade, sessão e cópia `VCR` local sem RLS nativa de banco |
| **Payment Simulator SQLite** | `core-zero-t04-payments` (`src/db/schema.sql`) | `player`, `analyst`, `admin` em `users.role` | Tabelas SQLite locais com `sessions`, `ledger`, `rounds`, pagamentos e webhooks sintéticos | Isolado em SQLite com tokens opacos `czs_*` desconectados do PAM e sem RLS |

## 2. Topologia Alvo de Roles PostgreSQL 17 (Menor Privilégio)

Todas as roles operacionais possuem `NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOINHERIT` (exceto herança controlada apenas no probe de auditoria) e autenticação `SCRAM-SHA-256`.

| Role PG17 | Login | Papel no Banco | Privilégios / Limites |
| --- | --- | --- | --- |
| `cz_owner` | `NOLOGIN` | Dona exclusiva dos schemas `sec_app` e `sec_lab` e de todas as tabelas/funções | Detém DDL em fase de migration; **não** usada por aplicações em runtime |
| `cz_lab_owner_probe` | `LOGIN` (`IN ROLE cz_owner`) | Sonda de verificação no laboratório | Prova que `FORCE ROW LEVEL SECURITY` bloqueia inclusive consultas executadas pela dona da tabela |
| `cz_app_runtime` | `LOGIN` | Runtime do BFF/serviço de conta e sessões | `SELECT`, `INSERT` e `UPDATE` restrito por coluna (`display_name`, preferências, `revoked_at`); **zero escrita** em ledger, auditoria ou histórico |
| `cz_ledger_writer` | `LOGIN` | Serviço exclusivo do Financial Core | `SELECT`, `INSERT`, `UPDATE (available_balance, reserved_balance, status)` em carteiras e `INSERT` append-only em `lab_ledger_entries`, `player_history`, `lab_audit_events`; zero `UPDATE`/`DELETE` em ledger/auditoria |
| `cz_auditor_ro` | `LOGIN` | Leitura de auditoria e reconciliação | `SELECT` estrito em `admin_records`, `lab_audit_events`, `lab_wallets`, `lab_ledger_entries`, `player_history`, `test_sessions`; zero escrita |
| `cz_support_ro` | `LOGIN` | Consulta operacional limitada de suporte | `SELECT` via view `sec_lab.v_support_player_summary` (`security_invoker = true`, sem `email`/segredos) e consulta read-only escopada |
| `cz_backup_ro` | `LOGIN` | Execução de backup lógico (`pg_dump`) | `SELECT` em tabelas de negócio para snapshot local; sem escrita |

## 3. Mecanismos PostgreSQL 17 Investigados

1. **`ENABLE` vs `FORCE ROW LEVEL SECURITY`:** Sem `FORCE`, o dono da tabela (`tableowner`) e roles com `BYPASSRLS` ignoram todas as policies; no PG17, aplicar `ENABLE` + `FORCE` garante que nem `cz_owner` contorne RLS acidentalmente.
2. **`USING` vs `WITH CHECK`:** `USING` filtra linhas existentes visíveis em `SELECT`/`UPDATE`/`DELETE`; `WITH CHECK` valida o novo estado gravado em `INSERT`/`UPDATE`. Policies devem ser separadas por operação (`FOR SELECT`, `FOR INSERT`, `FOR UPDATE`, `FOR DELETE`), evitando `FOR ALL` e exigindo `(SELECT current_actor_id()) IS NOT NULL`.
3. **`GRANT`/`REVOKE` antes de `ENABLE RLS`:** RLS filtra linhas após a checagem de privilégios SQL. Sem `REVOKE ALL ON ... FROM PUBLIC` e `GRANT` explícito por coluna/operação, ou sobra excesso de poder (ex.: `UPDATE` em `owner_id` ou `account_role`) ou ocorre `permission denied`.
4. **`SECURITY DEFINER` e Views (`security_invoker`):** Funções `SECURITY DEFINER` rodam com privilégios do criador — exigem `SET search_path = ''`, referências schema-qualified, `REVOKE ALL FROM PUBLIC`, justificativa explícita e dono não-superuser. Views no PG15+ exigem `WITH (security_invoker = true)` para não bypassar RLS do chamador.
5. **Contexto transacional vs Connection Pooling:** `SET` (sessão) persiste após o `COMMIT` e vaza entre requisições no `pgxpool`; no laboratório, `sec_app.set_tx_context(...)` usa exclusivamente `pg_catalog.set_config(..., true)` (`SET LOCAL`), apagado automaticamente no `COMMIT` ou `ROLLBACK`.

## 4. Referências Open-Source, Licenças e Decisão de Não Adoção Integral

| Referência | Licença Verificada | Padrão Aproveitado no `CORE_ZERO` | Por que não instalar integralmente |
| --- | --- | --- | --- |
| `postgres/postgres` (v17) | `PostgreSQL License` | `FORCE RLS`, `security_invoker`, `pg_catalog.set_config(..., true)`, coluna-level `GRANT` | Já é o SGBD oficial do Financial Core |
| `ory/kratos` | `Apache-2.0` (core); OEL em SSO/SCIM enterprise | Fluxos separados `browser`/`api`, `aal1`/`aal2` TOTP, cookies/sessões com revogação | Evita novo serviço/banco paralelo fora do escopo local e recursos sob licença OEL |
| `openfga/openfga` | `Apache-2.0` | Matriz declarativa de testes positivos/negativos por relação/ator e bypass de cache em mutações | ReBAC em grafo é excessivo para hierarquia direta `owner_id` + RBAC fixo |
| `tigerbeetle/tigerbeetle` | `Apache-2.0` | Partidas dobradas estritas, reservas `two-phase`, imutabilidade append-only e ordenação de locks | Motor Zig dedicado substituiria o schema relacional já validado no Financial Core |
| `blnkfinance/blnk` | `Apache-2.0` | Separação explícita entre saldo disponível, inflight/reservado e trilha compensatória | Já coberto pelo Financial Core em Go 1.26 + PG17 (`internal/ledger`) |
| `OWASP/ASVS` & `CheatSheetSeries` | `CC BY-SA 4.0` | Checklist BOLA/BFLA, `Session Management`, `Authorization`, `CSRF`, `Password Storage` | Documentação normativa, não dependência de código |
