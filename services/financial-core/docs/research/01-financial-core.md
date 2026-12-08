# Pesquisa Técnica 01 — Núcleo Financeiro Transacional (`CORE_ZERO`)

**Contexto:** Laboratório privado de iGaming com créditos exclusivamente fictícios (`FCRED`), sem valor monetário nem possibilidade de conversão em dinheiro. Este documento consolida a investigação arquitetural exigida antes da implementação do Financial Core em Go + PostgreSQL.

---

## 1. Síntese das Referências Estudadas

### 1.1 TigerBeetle (`github.com/tigerbeetle/tigerbeetle`)
- **Single-Threaded State Machine & Single-Writer Principle:** O motor de execução do TigerBeetle processa regras contábeis sequencialmente em uma única thread de CPU. Em workloads financeiros com contas altamente disputadas (*hot accounts*, como conta da casa/tesouraria), paralelizar escritas entre threads gera *lock contention*, *mutex waits* e *cache-line bouncing* que degradam o throughput. A execução sequencial elimina locks cruzados e garante **strict serializability** (linearizabilidade) por construção.
- **Viewstamped Replication (VSR):** Consenso crash-fault tolerant com replicação concorrente de *prepares* para backups, aplicando as mutações deterministicamente na máquina de estados após o quórum de commit.
- **`io_uring` Exclusivo:** I/O de rede e disco totalmente assíncrono em lote via Linux `io_uring`, amortizando syscalls e permitindo leituras paralelas em LSM-tree enquanto a lógica contábil permanece determinística.
- **Pervasive Batching:** Em vez de transações interativas OLTP com múltiplos round-trips segurando locks, o TigerBeetle move a lógica contábil para dentro do banco e aceita lotes de até **8.190 transferências por chamada**, amortizando `fsync` e consenso por lote.
- **Deterministic Simulation Testing (DST):** Toda a máquina de estados roda deterministicamente sob relógio e rede simulados, possibilitando testar partições, quedas de disco e *clock drift* de forma reproduzível.

### 1.2 TigerBeetle Two-Phase Transfers (`docs.tigerbeetle.com/coding/two-phase-transfers/`)
- **Fase 1 (Pending / Reserva):** Uma transferência com `flags.pending` reserva saldo movendo o valor para contadores pendentes (`debits_pending` na origem e `credits_pending` no destino) **sem alterar** os saldos liquidados (`debits_posted` / `credits_posted`). Isso impede *double spending* durante fluxos assíncronos (apostas em andamento, pré-autorizações, escrow).
- **Fase 2 (Resolução Única):** Toda transferência pendente pode ser resolvida **no máximo uma vez** referenciando o `pending_id`:
  - `post_pending_transfer`: liquida o valor total ou parcial nos saldos *posted* e libera o excedente reservado (no caso de captura parcial).
  - `void_pending_transfer`: cancela a reserva e devolve integralmente o valor ao saldo disponível.
  - Expiração determinística por `timeout`: se não for resolvida no prazo, a reserva expira e retorna o valor ao saldo disponível.
- **Imutabilidade:** Registros pendentes, liquidados e cancelados são imutáveis; nenhuma linha é sobrescrita ou apagada.
- **Aplicação no `CORE_ZERO`:** Modelamos `wallet_reservations` (`PENDING`, `CAPTURED`, `RELEASED`, `EXPIRED`) com `available_balance`, `reserved_balance` e `posted_balance` (`available + reserved`), além de criação de `ledger_transaction` imutável na captura (total ou parcial) e devolução automática de troco na captura parcial.

### 1.3 `jackc/pgx` v5 (`github.com/jackc/pgx`)
- Driver nativo PostgreSQL em protocolo binário, eliminando conversões textuais desnecessárias e overhead de `database/sql`.
- `pgxpool` gerencia pool com estatísticas vivas (`Stat()` — `AcquiredConns`, `MaxConns`, `IdleConns`, usadas no sinal de saturação OTel).
- `BeginTx` suporta níveis de isolamento (`pgx.ReadCommitted`, `pgx.RepeatableRead`, `pgx.Serializable`) e modos `ReadOnly`.
- Erros estruturados via `*pgconn.PgError` permitem distinguir deterministicamente violações de integridade (`23505` unique, `23514` check), falhas de serialização (`40001`) e deadlocks (`40P01`), habilitando retries seguros apenas em erros transientes.

### 1.4 `sqlc` (`github.com/sqlc-dev/sqlc`)
- Abordagem **SQL-first**: gera código Go fortemente tipado diretamente das queries SQL e do schema das migrations, eliminando ORMs, reflexão e *impedance mismatch*.
- Com `sql_package: "pgx/v5"`, expõe `Queries.WithTx(tx)` para compor múltiplas queries na mesma transação ACID sem vazamento de abstração.
- Toda query no `CORE_ZERO` lista colunas explicitamente (sem `SELECT *`) para evitar quebras silenciosas em evolução de schema.

### 1.5 `testcontainers-go` (`github.com/testcontainers/testcontainers-go`)
- Permite provisionar instâncias reais efêmeras de PostgreSQL (`modules/postgres`) e Redis (`modules/redis`) com *wait strategies* explícitas, evitando mocks enganosos de SQL ou comportamento de locks.
- No ambiente `CORE_ZERO`, `internal/testutil` implementa o runner via `testcontainers-go` quando há Docker daemon ativo e fallback automático para `PostgreSQL 17` (`initdb`/`pg_ctl`) + `Redis 8` reais em `TempDir` quando o host não possui Docker daemon.

### 1.6 Níveis de Isolamento no PostgreSQL (`postgresql.org/docs/current/transaction-iso.html`)
- **Read Committed (padrão):** Cada comando dentro da transação obtém um snapshot novo dos dados já commitados. Não há *dirty reads*. Se um `UPDATE`, `DELETE` ou `SELECT ... FOR UPDATE` encontra uma linha bloqueada por outra transação, aguarda o fim dela e **reavalia** o predicado sobre a versão commitada mais recente (ou aborta se a outra transação mudou a linha de forma incompatível após a leitura anterior em níveis mais altos).
- **Repeatable Read:** A transação usa o snapshot da primeira instrução até o fim. Previne *non-repeatable reads* e anomalias de leitura suja/fantasma padrão no MVCC do Postgres, e aborta com `40001` (`could not serialize access due to concurrent update`) se tentar atualizar linha modificada concorrentemente. Excelente para **leitura de reconciliação (`REPEATABLE READ READ ONLY`)**, pois garante visão pontual consistente de todo o banco sem bloquear escritas. Não previne *write skew* em leituras disjuntas sem locks explícitos.
- **Serializable (SSI — Serializable Snapshot Isolation):** Garante equivalência a execução serial sem locks bloqueantes tradicionais, usando *predicate locks* (`SIRead`) para detectar ciclos de dependência rw-antidependency. Exige loop de retry para `40001`. Sob alta contenção em *hot accounts* (ex.: casa ou mesma carteira recebendo centenas de requisições simultâneas), SSI gera alta taxa de aborts (`40001`) e retries em cascata.
- **Decisão para o `CORE_ZERO`:**
  - Operações transacionais de escrita: **`READ COMMITTED` + locking pessimista explícito ordenado (`SELECT ... FOR UPDATE ORDER BY id ASC`)**. A ordenação determinística por UUID impede deadlocks em fluxos bilaterais (`A -> B` vs `B -> A`), elimina *write skew* nas carteiras travadas e serializa a fila na linha correta sem aborts desnecessários por falso-positivo de *predicate lock*.
  - Reconciliação contábil: **`REPEATABLE READ READ ONLY`**, garantindo snapshot global atômico de `ledger_entries`, `wallets` e `wallet_reservations` sem bloquear o tráfego transacional.

---

## 2. Análise dos 12 Pilares Obrigatórios

### 2.1 Double-Entry Accounting (Contabilidade de Partidas Dobradas)
Toda movimentação financeira altera no mínimo duas contas com soma algébrica zero: para toda `ledger_transaction`, a soma dos lançamentos `DEBIT` é **estritamente igual** à soma dos lançamentos `CREDIT` ($\sum \text{DEBIT} = \sum \text{CREDIT}$).
- Contas de natureza credora (`LIABILITY` para jogadores, `REVENUE` para casa/taxas, `EQUITY`): `CREDIT` aumenta o saldo disponível; `DEBIT` reduz.
- Contas de natureza devedora (`ASSET` como `system:mint`, `EXPENSE`): `DEBIT` aumenta; `CREDIT` reduz.
- Todos os valores são inteiros `int64` (`BIGINT` no PostgreSQL) em unidades indivisíveis de crédito fictício. **Proibido** `float32`/`float64` para evitar erros de arredondamento IEEE-754.

### 2.2 Immutable Financial Ledgers
Lançamentos confirmados jamais sofrem `UPDATE` ou `DELETE`. Correções ocorrem apenas por novas transações compensatórias (`REVERSAL`). No `CORE_ZERO`, triggers `BEFORE UPDATE OR DELETE` nas tabelas `ledger_transactions`, `ledger_entries` e `audit_events` bloqueiam mutações diretamente no PostgreSQL, além de um trigger `BEFORE INSERT` impedir inserção tardia de `ledger_entries` em transações antigas (`created_xact_id <> pg_current_xact_id()`).

### 2.3 ACID Transactions
- **Atomicidade:** Idempotência, locks de carteira, criação da transação, pares de lançamentos, atualização de saldos materializados, registro no outbox e auditoria ocorrem na **mesma** transação PostgreSQL. Qualquer erro executa `ROLLBACK` completo.
- **Consistência:** Garantida simultaneamente na aplicação (`ValidateBalancedEntries`, `SafeAdd`/`SafeSub`) e no banco (`CHECK` constraints de saldo não negativo para `PLAYER`, `amount > 0`, e `CONSTRAINT TRIGGER DEFERRABLE INITIALLY DEFERRED` validando o balanceamento no `COMMIT`).
- **Isolamento:** Pessimista ordenado (`FOR UPDATE`) em `READ COMMITTED` para mutações; `REPEATABLE READ READ ONLY` para reconciliação.
- **Durabilidade:** `synchronous_commit = on` com WAL persistido em disco antes da resposta ao cliente.

### 2.4 Transaction Isolation
Comparação prática adotada:
- `READ COMMITTED + FOR UPDATE` ordenado serializa apenas as carteiras envolvidas e reduz contenção global.
- `SERIALIZABLE` permanece adequado quando há múltiplos predicados complexos entre tabelas sem chave primária fixa para travar, mas requer budget de retry e sofre degradação severa em *hot rows*.
- Mantemos ainda retry com *full jitter* apenas para raros `40001`/`40P01` (respeitando deadline do `context.Context`).

### 2.5 Optimistic vs Pessimistic Locking
- **Optimistic Locking (`version`):** Bom para baixa contenção; em alta contenção (ex.: 500–1.000 goroutines sobre a mesma carteira ou conta da casa), causa tempestade de *retries* e desperdício de CPU/conexões.
- **Pessimistic Locking (`SELECT ... FOR UPDATE`):** Ideal para ledger com contenção alta, pois enfileira transações concorrentes na camada do Postgres com ordenação determinística de locks (`ORDER BY wallet_id ASC`) para impedir deadlocks.
- A coluna `wallets.version` é mantida monotonicamente incrementada como trilha de auditoria e verificação complementar.

### 2.6 Idempotency Keys
- Clientes enviam `Idempotency-Key` obrigatória em toda operação de escrita.
- A chave é escopada por `(operation, key)` com `PRIMARY KEY (operation, key)` e `request_hash` (SHA-256 sobre JSON canônico determinístico).
- Fluxo dentro da transação:
  1. `INSERT ... ON CONFLICT (operation, key) DO NOTHING RETURNING ...` (nunca `SELECT` antes de `INSERT`, evitando race condition de criação dupla).
  2. Se já existe: compara `request_hash`. Se diferente, retorna **HTTP 409 Conflict** (`ErrIdempotencyConflict`). Se igual e `COMPLETED`, devolve a resposta originalmente persistida com header `Idempotent-Replay: true`.
  3. Se inserida agora: executa a operação, grava `response_status`, `response_body` e `resource_id` na tabela `idempotency_keys` e commita tudo atomicamente.

### 2.7 Transactional Outbox Pattern
Para evitar o problema de *dual write* (commitar no banco e falhar ao publicar no broker, ou publicar antes de um rollback), todo evento de domínio (`wallet.created`, `ledger.transaction.posted`, `wallet.reservation.*`, `reconciliation.completed`) é gravado em `outbox_events` **dentro da mesma transação** das tabelas financeiras. Um relay assíncrono consome lotes com `SELECT ... FOR UPDATE SKIP LOCKED`, entrega *at-least-once* e aplica backoff exponencial com jitter em falhas.

### 2.8 Event Replay
Como `outbox_events` preserva ordem monotônica por `id BIGSERIAL` (correspondente à ordem de criação transacional) e payload imutável, o método `ReplayEvents(afterID, limit)` permite reprocessar eventos ordenadamente para reconstruir projeções de leitura ou recuperar consumidores após falhas sem tocar nas tabelas primárias do ledger.

### 2.9 Race Conditions
Principais vetores mitigados:
1. **Concorrência de criação de idempotency key:** mitigada com `PRIMARY KEY` + `ON CONFLICT DO NOTHING`.
2. **Inversão de ordem de locks (`A -> B` vs `B -> A`):** mitigada ordenando sempre os UUIDs das carteiras travadas em ordem crescente antes de `SELECT ... FOR UPDATE`.
3. **Captura e cancelamento simultâneos da mesma reserva:** mitigados travando `wallet_reservations` (`FOR UPDATE`) **antes** das carteiras, seguindo hierarquia fixa: `idempotency_keys -> wallet_reservations -> wallets -> ledger_* -> outbox -> audit`.
4. **Estorno concorrente duplo da mesma transação:** mitigado por índice único `UNIQUE (reversed_transaction_id) WHERE reversed_transaction_id IS NOT NULL` em `ledger_transactions`.

### 2.10 Double Spending
Prevenido em três camadas independentes:
1. Lock exclusivo `FOR UPDATE` na carteira de origem antes de checar `available_balance >= amount`.
2. Reserva em duas fases (`Reserve` deduz imediatamente `available_balance` e move para `reserved_balance`), impedindo uso simultâneo do mesmo crédito em duas apostas.
3. Constraint físico no PostgreSQL (`CHECK (owner_type <> 'PLAYER' OR available_balance >= 0)` e `CHECK (reserved_balance >= 0)`), impossibilitando saldo negativo mesmo diante de bug na camada Go.

### 2.11 Balance Reconciliation
A reconciliação valida 7 invariantes em snapshot `REPEATABLE READ READ ONLY`:
1. Soma global `SUM(DEBIT) == SUM(CREDIT)`.
2. Zero transações sem pelo menos 2 lançamentos ou desbalanceadas.
3. `wallets.posted_balance == saldo_derivado_de_ledger_entries(account_id)` para 100% das carteiras.
4. `wallets.reserved_balance == SUM(wallet_reservations.amount WHERE status = 'PENDING')`.
5. `wallets.available_balance == posted_balance - reserved_balance`.
6. Zero carteiras `PLAYER` com `available_balance < 0` ou `reserved_balance < 0`.
7. Zero reservas `CAPTURED` sem `ledger_transaction_id`.

Resultados são gravados em `reconciliation_runs` com contagem, lista de discrepâncias (se houver) e duração.

### 2.12 Compensating Transactions (Estornos)
Em um ledger imutável, erros ou cancelamentos pós-liquidação são corrigidos por uma transação `REVERSAL` vinculada via `reversed_transaction_id`, invertendo exatamente os sentidos (`DEBIT <-> CREDIT`) de cada entrada original.
- Impede estorno de uma transação já estornada (constraint único + validação de domínio).
- Bloqueia estorno se o destinatário for `PLAYER` e já tiver gasto os fundos (preservando ausência de saldo negativo em carteiras de jogadores).

---

## 3. Decisão Arquitetural Inicial

Adota-se **PostgreSQL 17 como única fonte de verdade** na Fase 1 (`CORE_ZERO`), utilizando `pgx/v5`, `sqlc`, triggers de integridade contábil, Redis exclusivamente como cache não financeiro (*fail-open*) e Transactional Outbox para integração assíncrona. O **TigerBeetle** permanece avaliado como evolução futura formalmente documentada no ADR-0001 para cenários em que a contenção de *hot accounts* ultrapasse o limite vertical do single-leader PostgreSQL, **nunca** operando com dois ledgers concorrentes como fonte de verdade para o mesmo saldo.
