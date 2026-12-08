# Matriz de Acesso RLS — Domínios e 8 Identidades (`CORE_ZERO` — Missão `05B`)

- **Base normativa:** Briefing Master Esmeralda (pág. 25, 27–28) + PostgreSQL 17 `FORCE ROW LEVEL SECURITY` + `GRANT`/`REVOKE` por coluna.
- **Princípio de isolamento:** Nenhuma role de runtime possui `SUPERUSER` ou `BYPASSRLS`; contexto sem ator válido ou com `audience` incompatível recebe negação total (`0` linhas / `42501`).

## 1. Classificação de Tabelas (Financial Core Estável + Domínios do Laboratório)

| Tabela | Origem | Classificação | Dono / Proprietário de Negócio | Regra de Mutabilidade |
| --- | --- | --- | --- | --- |
| `accounts` | Financial Core PG17 | Exclusiva de serviço | Plano de contas (`INTERNAL_SERVICE`) | Somente serviço contábil autorizado |
| `wallets` / `lab_wallets` | Financial Core PG17 / Lab | Privada (saldo autoritativo) | `owner_id` (`PLAYER` ou `SYSTEM`) | Leitura do próprio dono / escopo; saldo mutado só por `cz_ledger_writer` |
| `ledger_transactions` | Financial Core PG17 | Imutável / exclusiva de serviço | Referência dupla (`debit` / `credit`) | `INSERT` atômico na mesma xact; `UPDATE`/`DELETE` proibidos por trigger |
| `ledger_entries` / `lab_ledger_entries` | Financial Core PG17 / Lab | Imutável append-only | `wallet_id` / `owner_id` | Leitura restrita; escrita proibida a players e admins humanos (`REVOKE` + trigger) |
| `wallet_reservations` | Financial Core PG17 | Exclusiva de serviço | `source_wallet_id` / `destination_wallet_id` | Ciclo two-phase via Financial Core |
| `idempotency_keys`, `outbox_events` | Financial Core PG17 | Exclusiva de serviço | Chave técnica de operação | Invisível ao jogador e suporte |
| `reconciliation_runs` | Financial Core PG17 | Administrativa / auditoria | Sistema contábil | Escrita apenas serviço; leitura por `AUDITOR` / `OPERATOR` |
| `audit_events` / `lab_audit_events` | Financial Core PG17 / Lab | Imutável append-only / auditoria | Ator / entidade | `UPDATE`/`DELETE` proibidos por trigger; player nunca lê eventos internos |
| `player_profiles` | Lab (espelho PAM) | Privada com restrição de colunas | `owner_id` | `owner_id` imutável; `account_role` só via `sec_app.admin_set_account_role` |
| `player_preferences` | Lab (preferências UX) | Privada do titular | `owner_id` | `SELECT`/`INSERT`/`UPDATE` só do próprio `owner_id` (sem alterar `owner_id`) |
| `player_history` | Lab (rodadas/movimentos) | Privada imutável | `owner_id` | Leitura do titular / escopo; `UPDATE`/`DELETE` proibidos |
| `test_sessions` | Lab (sessões sintéticas) | Privada / controle de sessão | `owner_id` + `audience` | Player gerencia apenas suas sessões `core-zero-player-bff`; suporte/admin revoga |
| `admin_records` | Lab (governança backoffice) | Administrativa | `target_owner_id` / `created_by` | Zero leitura/escrita para `ANONYMOUS` e `PLAYER_*` |

## 2. Matriz de Acesso por Identidade (`SELECT / INSERT / UPDATE / DELETE`)

> Legenda: `S`=Select, `I`=Insert, `U`=Update, `D`=Delete, `—`=Negado (`0` linhas ou erro `42501`), `S*`=escopo próprio/restrito, `U(cols)`=somente colunas permitidas, `FN`=somente via função auditada `SECURITY DEFINER`.

| Identidade | `player_profiles` | `player_preferences` | `player_history` | `test_sessions` | `admin_records` | `lab_wallets` | `lab_ledger_entries` | `lab_audit_events` |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `ANONYMOUS` | `—` | `—` | `—` | `—` | `—` | `—` | `—` | `—` |
| `PLAYER_A` | `S*(A), I*(A), U(display_name)` | `S*(A), I*(A), U*(A)` | `S*(A)` | `S*(A,player), U*(revoked_at)` | `—` | `S*(A)` | `S*(A)` (**sem escrita**) | `—` |
| `PLAYER_B` | `S*(B), I*(B), U(display_name)` | `S*(B), I*(B), U*(B)` | `S*(B)` | `S*(B,player), U*(revoked_at)` | `—` | `S*(B)` | `S*(B)` (**sem escrita**) | `—` |
| `SUPPORT` (`admin-api`+MFA) | `S` (resumo via view s/ token) | `—` | `S` | `S, U(revoked_at)` | `S, I(nota)` | `S` | `—` | `—` |
| `OPERATOR` (`admin-api`+MFA) | `S` | `—` | `S` | `S` | `S, I` | `S` | `S` | `—` |
| `AUDITOR` (`admin-api`+MFA) | `S` | `—` | `S` | `S` | `S` | `S` | `S` | `S` |
| `ACCESS_ADMIN` (`admin-api`+MFA) | `S, FN(role outro user)` | `—` | `—` | `S, U(revoked_at)` | `S, I` | `S` | `—` | `S` |
| `INTERNAL_SERVICE` (`cz_ledger_writer`) | `S` | `—` | `S, I` | `—` | `—` | `S, I, U(saldos)` | `S, I` (**imutável**) | `S, I` (**imutável**) |

## 3. Regras Invioláveis de Controle de Acesso

1. **Ausência de contexto:** Qualquer consulta sem `sec_app.set_tx_context(...)` válido ou executada como `ANONYMOUS` retorna `0` linhas e recebe `42501` em mutações.
2. **Imutabilidade de `owner_id` e proteção anti-auto-elevação:** `owner_id` nunca possui `GRANT UPDATE` em `cz_app_runtime` e é bloqueado por trigger `guard_immutable_owner`. `account_role` não é gravável por `UPDATE` direto; apenas `ACCESS_ADMIN` autenticado em `core-zero-admin-api` com `mfa_verified = true` pode alterar papel de **terceiros** (`p_target_owner_id <> current_actor_id()`) via `sec_app.admin_set_account_role`, gravando trilha obrigatória em `lab_audit_events`.
3. **Separação de contextos e autoridade do ledger:** Papéis administrativos humanos (`SUPPORT`, `OPERATOR`, `AUDITOR`, `ACCESS_ADMIN`) são bloqueados pelas policies caso `session_aud <> 'core-zero-admin-api'` ou `mfa_verified <> true`. Nenhum jogador ou administrador humano recebe `INSERT`/`UPDATE`/`DELETE` em `lab_ledger_entries` ou alteração direta de saldo em `lab_wallets`.
4. **Proibições absolutas:** Nenhuma role ou função administrativa pode alterar resultados matemáticos, RTP individualizado, senhas arbitrariamente sem fluxo autorizado ou editar histórico/auditoria (`forbid_immutable_mutation`).
