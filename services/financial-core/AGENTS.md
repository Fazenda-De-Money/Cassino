# AGENTS.md — Política Permanente do Terminal 1 (`core-zero-financial-core`)

Escopo exclusivo deste repositório: **Financial Core** (Terminal 1).
Idioma obrigatório para documentação, commits e respostas: **pt-BR** (exceto termos técnicos, código e comandos). Nunca incluir assinaturas de IA em commits, código ou documentos.

---

## 1. Política Permanente Local-Only (Crítica)

É **expressamente proibido**:
- Executar `git push`.
- Publicar branches, tags ou releases.
- Abrir PRs ou Issues remotamente.
- Acionar GitHub Actions remotamente.
- Realizar deploy externo ou expor serviços fora de `127.0.0.1`.
- Modificar arquivos pertencentes a outros agentes/terminais.
- Reescrever histórico Git (`rebase`, `amend`, `squash`, `reset --hard` em histórico commitado).

Todo desenvolvimento deve permanecer local e pronto para publicação futura.

---

## 2. Política de Granularidade de Commits e Futuras PRs

- **Limite preferencial:** até **400 linhas** alteradas (`adições + exclusões`).
- **Limite absoluto:** **500 linhas** alteradas (`adições + exclusões`). Subdividir em commits funcionalmente coerentes caso ultrapasse.
- Antes de **cada** commit, executar obrigatoriamente:
  ```bash
  git diff --cached --stat
  git diff --cached --numstat
  git diff --cached --check
  ```
- Separar unidades reais de desenvolvimento (implementações, correções, refatorações, testes, migrations, instrumentação, benchmarks, documentação, scripts, configurações, hardening e regressões).
- Preservar todos os commits individualmente; **nunca** realizar squash.
- Registrar cada futura PR em `docs/pending-prs/terminal-01/PR-T01-XXX.md` (continuando a numeração existente), mantendo as branches locais correspondentes preservadas.

---

## 3. Invariantes de Engenharia e Segurança Financeira

- **Fonte única de verdade:** PostgreSQL (`synchronous_commit = on` obrigatório). Redis somente para cache não financeiro (*fail-open*).
- **Partidas dobradas & valores inteiros:** somente `int64` (`BIGINT`), nunca `float32`/`float64`.
- **Imutabilidade e ACID:** preservar triggers `forbid_mutation`, `enforce_same_xact_entry`, `verify_ledger_transaction_balanced` e constraints `CHECK`.
- **Autorização:** validar propriedade da carteira (anti-BOLA/IDOR) por principal autenticado; nunca confiar em `X-Actor-ID` para identidade ou autorização.
- **Portas padrão locais:** `127.0.0.1:8080` (API), `127.0.0.1:5432` (PostgreSQL), `127.0.0.1:6379` (Redis). Sempre checar conflitos antes de iniciar serviços e nunca encerrar processos de outros terminais.

---

## 4. Regras Permanentes de PostgreSQL Nativo, RLS e Automação (Missão 15A.1)

- **Motor nativo:** `SUPABASE_ENABLED = FALSE`, `NEON_CLOUD_DATABASE = FALSE`, persistência autoritativa exclusivamente em PostgreSQL 17 nativo em loopback (`127.0.0.1`), utilizando `SCRAM-SHA-256` e TLS (`sslmode=verify-full` nos scripts operacionais `scripts/db/*`). Proibido `trust` em linhas TCP de `pg_hba.conf`.
- **Segregação rigorosa de roles:** nenhuma role operacional (`cz_fc_runtime`, `cz_fc_auditor`, `cz_fc_reconciler`, `cz_fc_readonly`, `cz_fc_backup`, `cz_fc_monitor`) pode possuir `SUPERUSER`, `BYPASSRLS`, `CREATEDB`, `CREATEROLE` ou `REPLICATION`. Proibido conectar aplicações com `postgres`.
- **RLS + FORCE RLS e `ALTER DEFAULT PRIVILEGES`:** toda nova tabela de usuário ou domínio deve ter `ENABLE ROW LEVEL SECURITY`, `FORCE ROW LEVEL SECURITY`, políticas granulares por operação (`SELECT`, `INSERT`, `UPDATE`, `DELETE`), default deny sem contexto (`fc_sec.set_tx_context` / `SET LOCAL`), e revogação prévia de privilégios de `PUBLIC`.
- **Funções e Views seguras:** evitar `SECURITY DEFINER` quando `SECURITY INVOKER` atender; fixar sempre `SET search_path = ''` e nomes schema-qualified em funções e `security_invoker = true` em views.
- **Schemas e separação `CATALOG_V1`:** preservar integralmente as 10 tabelas e 40 políticas de `public`. Metadados de demonstrações e referências de assets experimentais residem em `presentation.*` (`is_catalog_v1 = FALSE`), proibindo armazenamento de binários no PostgreSQL.
- **Automação obrigatória antes de entrega:** validar fluxo `make db-bootstrap`, `make db-migrate-check`, `make db-audit`, `make db-test`, `make db-backup` e `make db-restore-test` mantendo segredos fora do Git (`.runtime-nextgen/*/secrets.env`, `chmod 600`) e nunca imprimindo credenciais ou DSNs.
