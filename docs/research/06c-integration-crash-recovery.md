# Pesquisa Técnica 06C — Integração Distribuída, Sagas, WAL e Crash Recovery

- **Escopo:** Fundamentação técnica do Terminal 2 para integração real do `CORE_ZERO Game Engine` ao `Financial Core` (PostgreSQL 17), persistência durável de estado/sementes, *fault injection* e profiling de memória.
- **Referências estudadas:**
  - `https://github.com/tigerbeetle/tigerbeetle` (Two-Phase Transfers, timeouts determinísticos, VOPR / Deterministic Simulation Testing)
  - `https://github.com/jackc/pgx` (`pgxpool`, prepared statements, isolamento e latência de commit)
  - `https://github.com/testcontainers/testcontainers-go` (ambientes efêmeros isolados)
  - `https://github.com/uber-go/goleak` (`VerifyTestMain` e prevenção de vazamento de goroutines em servidores HTTP e clients keep-alive)
  - `https://github.com/grafana/k6` (testes de carga reproduzíveis e thresholds p95/p99)
  - `https://pkg.go.dev/crypto/rand` e `https://www.postgresql.org/docs/current/` (WAL, `fsync`, atomic rename, `synchronous_commit = on`)

---

## 1. Consistência Transacional Distribuída e Padrão Saga (Two-Phase Transfers)

1. **Lições do TigerBeetle (Two-Phase Transfers):**
   - A separação entre **Phase 1 (Pending / Reserve)** e **Phase 2 (Post / Capture ou Void / Release)** elimina a necessidade de alterar saldos definitivos antes do resultado do evento de negócio estar confirmado.
   - No `CORE_ZERO`, o **Financial Core** (Terminal 1) implementa exatamente esse modelo em `POST /v1/reservations`, `POST /v1/reservations/{id}/capture`, `POST /v1/reservations/{id}/release` e `GET /v1/reservations/{id}`, com `ttl_seconds` e expiração server-side (`EXPIRED`).
2. **Compensação de Saga e Fonte Única de Verdade:**
   - Como o Game Engine e o Financial Core são serviços separados (sem transação distribuída XA/2PC bloqueante), o ciclo de rodada é uma **Saga orquestrada** pelo `Engine`:
     - Antes de `Outcome != nil`: compensação segura via `Release` (`CANCELLED`).
     - Após `Outcome != nil` persistido em WAL com `fsync`: **ponto de não-retorno (pivot transaction)** — a única direção permitida é `Capture + Payout` (`Settle`), repetida de forma idempotente até confirmação.
   - **Proibição de dual-ledger:** o Game Engine nunca mantém saldo paralelo em produção; em indisponibilidade do Financial Core, falha de forma controlada (`503` / `ErrSettlementFail` → `RECONCILIATION_REQUIRED`).

---

## 2. Máquinas de Estado Duráveis, WAL, `fsync` e Atomic Rename

1. **Invariantes do WAL (inspirado no WAL do PostgreSQL):**
   - **Write-ahead antes da ação externa irreversível:** o `RoundRecord` em `OUTCOME_GENERATED` e cada alocação de `Nonce`/`Seed` no `SeedWALStore` devem ser gravados e sincronizados com `fsync` **antes** do retorno ao cliente ou chamada de `Settle`.
   - **Proteção contra corrupção parcial (*torn tail* vs adulteração):**
     - Cada registro gravado recebe envelope `WALFrame{Seq, Checksum, Payload}` com SHA-256 explícito.
     - Uma linha truncada exclusivamente no **último byte/EOF** (queda de energia durante `write`) pode ser recuperada/truncada com segurança no startup se não houver registros posteriores; qualquer checksum inválido no **meio** do arquivo indica adulteração ou corrupção grave e aborta o startup (`ErrTamperedRecord`).
   - **Compaction atômica:** reescrever snapshot compactado em arquivo temporário → `file.Sync()` → `os.Rename()` → `dir.Sync()`, garantindo atomicidade POSIX sem janela de arquivo vazio.

---

## 3. Idempotent Consumers, Outbox e Semântica *Exactly-Once* de Negócio

1. **Chaves determinísticas por transição de negócio:**
   - Reserva: `reserve:<round_id>`
   - Captura: `settle:<round_id>:capture`
   - Payout: `settle:<round_id>:payout`
   - Cancelamento: `cancel:<round_id>`
   - O Financial Core já persiste `idempotency_keys` e `transactional_outbox` dentro da mesma transação ACID PostgreSQL (`synchronous_commit = on`).
2. **Consulta de estado remoto antes da recuperação:**
   - Inspirado na inspeção de estado de transfers do TigerBeetle: se um timeout de rede ocorreu após o Financial Core efetivar um `Reserve` ou `Capture`, o `RecoverPendingRounds` consulta `GET /v1/reservations/{id}` antes de decidir entre retentar `Settle`, concluir `CancelReserve` ou escalar para `RECONCILIATION_REQUIRED`.

---

## 4. Fault Injection, Vazamento de Goroutines (`goleak`) e Profiling

1. **Matriz de falhas (A–J) inspirada em DST/VOPR:** injeção determinística de timeout, HTTP `500`, `409`, `503`, corpo inválido e perda de ACK *após* execução bem-sucedida no servidor financeiro, seguida de reinicialização real de `Engine`, `RoundStore` e `SeedWALStore` a partir do disco.
2. **Detecção de vazamento de goroutines:** em servidores HTTP e `http.Client`, keep-alives ociosos e handlers sem `Shutdown` gracioso vazam goroutines. O padrão de `uber-go/goleak` (`CloseIdleConnections()`, `Shutdown(ctx)` e contagem/checagem de goroutines nos testes) é aplicado ao `httpapi.Server` e aos testes de integração.
3. **Profiling Go (`pprof`):** além de `-cpuprofile` e `-memprofile`, usar `-mutexprofile` e `-blockprofile` para separar contenção de `roundLocks`/mutex de `Ledger` vs I/O de WAL `fsync` vs latência de rede HTTP+PostgreSQL.
