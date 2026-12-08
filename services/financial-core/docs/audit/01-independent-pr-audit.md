# Relatório de Auditoria Independente de PR — `CORE_ZERO` Financial Core

**Auditor:** Senior Security Engineer & Independent Code Reviewer  
**Repositório:** `/home/curto-circuito/Documentos/DEV/core-zero-financial-core` (`feat/mission-01-financial-core`)  
**Referências:** [Semgrep](https://github.com/semgrep/semgrep), [GitHub CodeQL Action](https://github.com/github/codeql-action), `govulncheck`, revisão manual linha a linha e execução de testes com `-race`.

---

## 1. Resumo Executivo e Metodologia

1. **Inspeção completa do diff e contratos entre módulos:** Revisão de todas as camadas (`migrations/`, `sql/queries/`, `internal/domain/`, `internal/ledger/`, `internal/api/`, `internal/cache/`, `internal/telemetry/`, `cmd/core-zero/`, `Dockerfile`, `docker-compose.yml`).
2. **Baseline pré-correção:**
   - `go test -race ./...`: `internal/domain` e `internal/ledger` passaram, **`internal/api` falhou com panic no `http.ServeMux`**.
   - **Semgrep** (`p/golang`, `p/security-audit`, `p/owasp-top-ten`, `p/docker`): **2 findings blocking** (`math/rand/v2` em `tx.go` e `outbox.go`).
   - **govulncheck**: **1 vulnerabilidade afetando o código** (`GO-2026-6865` em `github.com/klauspost/compress@v1.20.1`).
   - **Revisão manual:** Identificou **8 defeitos adicionais** (2 P0 financeiros, 2 P1 de segurança/autorização, 2 P2 de consistência/idempotência e 2 P3 de disponibilidade/hardening).
3. **CodeQL:** Não há CLI `codeql` instalado neste host; foi criado workflow [`.github/workflows/security-audit.yml`](../../.github/workflows/security-audit.yml) com `github/codeql-action/init`, `autobuild` e `analyze` (`security-extended`, pinado por commit SHA de 40 caracteres) para execução obrigatória no CI.

---

## 2. Achados Detalhados, Correções e Regressões

### `AUDIT-001` — Reserva e captura permitiam origem não credora (*debit-normal*)
- **Severidade:** `P0` (Corrupção financeira)
- **Arquivo e linha:** `internal/ledger/service.go:377-382` e `513-538` (pré-correção)
- **Causa raiz:** `Reserve` e `CaptureReservation` apenas reduziam `available_balance` / `reserved_balance` sem validar que a conta de origem era *credit-normal* (`LIABILITY`, `EQUITY`, `REVENUE`). Se uma conta *debit-normal* (`ASSET` ou `EXPENSE`) fosse reservada e capturada com `DirectionDebit`, `SignedDelta(ASSET, DEBIT, amt)` seria `+amt` (aumentando saldo na reconciliação enquanto `CaptureReservation` reduzia `reserved_balance` sem somar `+amt` no destino da origem), causando divergência permanente entre `wallets.posted_balance` e `ledger_entries`.
- **Impacto:** Quebra da equação contábil na reconciliação e divergência silenciosa de saldo.
- **Evidência:** Inspeção manual em `Reserve` e `CaptureReservation` comparada com `ReconcileWalletSnapshots` em `sql/queries/reconciliation.sql`.
- **Correção implementada:** `Reserve` e `CaptureReservation` agora validam explicitamente `domain.SignedDelta(domain.AccountType(src.AccountType), domain.DirectionDebit, amt) == -amt`, além de bloquear `system:mint`.
- **Teste de regressão:** `TestAuditRegressions_Ledger/AUDIT-001_rejects_debit_normal_or_mint_reservation_source` em [`internal/ledger/audit_regression_test.go`](../../internal/ledger/audit_regression_test.go).
- **Resultado após correção:** PASS — rejeitado com erro tipado e reconciliação final com `0` divergências.

### `AUDIT-002` — Estorno em cadeia permitido (*reversing a reversal*)
- **Severidade:** `P0` (Corrupção financeira)
- **Arquivo e linha:** `internal/ledger/service.go:834-882` (pré-correção)
- **Causa raiz:** `ReverseTransaction` verificava apenas `GetReversalForTransaction(origTx.ID)` (impedindo dois estornos para a mesma transação original), mas não impedia estornar uma transação cujo `transaction_type == "REVERSAL"`, permitindo estorno do estorno indefinidamente em cadeia.
- **Impacto:** Loops compensatórios e inflação/oscilação indevida de histórico e saldos após liquidação já revertida.
- **Evidência:** Ausência de checagem de `origTx.TransactionType == "REVERSAL"` em `ReverseTransaction`.
- **Correção implementada:** Adicionado `domain.ErrCannotReverseReversal` (HTTP `409 Conflict`) e bloqueio explícito quando `origTx.TransactionType == "REVERSAL"` em `internal/ledger/service.go`.
- **Teste de regressão:** `TestAuditRegressions_Ledger/AUDIT-002_blocks_reversing_a_reversal`.
- **Resultado após correção:** PASS.

### `AUDIT-003` — Abuso de contas de sistema (`system:mint` e `system:house`) via `Transfer` / `Reserve`
- **Severidade:** `P1` (Autorização e segurança financeira)
- **Arquivo e linha:** `internal/ledger/service.go:280-332`, `369-382` e `1118-1135` (pré-correção)
- **Causa raiz:** `Transfer` e `Reserve` aceitavam qualquer `wallet_id` ativo, permitindo que um chamador comum transferisse créditos a partir de `system:mint` (cunhagem não autorizada fora de `GrantCredits`) ou drenasse `system:house` (`allow_negative = true`).
- **Impacto:** Emissão irrestrita de créditos ou drenagem da banca da casa por clientes não administrativos.
- **Evidência:** `Transfer` e `Reserve` não verificavam `OwnerID == SystemMintOwnerID` nem `OwnerType == SYSTEM` por papel do ator.
- **Correção implementada:** `Transfer` e `Reserve` bloqueiam `system:mint` para qualquer ator (`ErrSystemAccountForbidden` / HTTP `403`) e bloqueiam débito/reserva em `OwnerType == SYSTEM` quando `actor.Type != "admin"`.
- **Teste de regressão:** `TestAuditRegressions_Ledger/AUDIT-003_blocks_system_mint_and_non_admin_system_drain`.
- **Resultado após correção:** PASS.

### `AUDIT-004` — Endpoints administrativos e financeiros expostos sem autenticação/autorização HTTP
- **Severidade:** `P1` (Autorização e segurança)
- **Arquivo e linha:** `internal/api/server.go:54-85` e `513-520` (pré-correção)
- **Causa raiz:** Todas as rotas (`/v1/grants`, `/v1/transactions/{id}/reverse`, `/v1/reconciliations`, `/v1/audit-events`, `/metrics`, etc.) estavam expostas sem verificação de credencial, e `actorFromRequest` aceitava `X-Actor-ID` sem sanitização com `Actor.Type` fixo.
- **Impacto:** Qualquer cliente HTTP podia emitir créditos (`POST /v1/grants`), estornar transações e consultar auditoria global.
- **Evidência:** Inspeção das rotas registradas em `registerRoutes()`.
- **Correção implementada:** Middleware `requireRole` com comparação em tempo constante (`crypto/subtle.ConstantTimeCompare`), separação estrita entre chaves `client` e `admin` (`401`/`403`), configuração *fail-closed* em `cmd/core-zero/main.go`, derivação do `Actor.Type` a partir do papel autenticado e sanitização estrita de `X-Actor-ID`.
- **Teste de regressão:** `TestAuditRegressions_HTTP/AUDIT-004_authz_enforcement` em [`internal/api/audit_regression_test.go`](../../internal/api/audit_regression_test.go).
- **Resultado após correção:** PASS.

### `AUDIT-005` — Uso de `math/rand/v2` sinalizado como blocking pelo Semgrep
- **Severidade:** `P1` (Segurança / SAST blocking)
- **Arquivo e linha:** `internal/ledger/tx.go:8` e `internal/ledger/outbox.go:5` (pré-correção)
- **Causa raiz:** Jitter de retry usava `math/rand/v2` em vez de `crypto/rand`.
- **Impacto:** Falha bloqueante no scanner Semgrep (`go.lang.security.audit.crypto.math_random.math-random-used`).
- **Evidência:** Saída do Semgrep reportando 2 findings blocking antes da correção.
- **Correção implementada:** Substituído por `cryptoRandInt64N` baseado em `crypto/rand` + `encoding/binary`.
- **Teste de regressão:** Reexecução integral do Semgrep (`p/golang`, `p/security-audit`, `p/owasp-top-ten`, `p/docker`).
- **Resultado após correção:** PASS — **0 findings** no Semgrep em 46 arquivos.

### `AUDIT-006` — Vulnerabilidade `GO-2026-6865` em `github.com/klauspost/compress@v1.20.1`
- **Severidade:** `P1` (Vulnerabilidade de dependência / DoS)
- **Arquivo e linha:** `go.mod` / `go.sum` (dependência transitiva alcançada por `domain.CanonicalRequestHash` segundo grafo de símbolos do `govulncheck`)
- **Causa raiz:** `github.com/klauspost/compress@v1.20.1` possuía bug de panic em frames de dois blocos (`GO-2026-6865`).
- **Impacto:** Risco potencial de panic em runtime.
- **Evidência:** Saída do `govulncheck ./...` (`Your code is affected by 1 vulnerability from 1 module`).
- **Correção implementada:** Atualizado `github.com/klauspost/compress` para `v1.20.5` e executado `go mod tidy`.
- **Teste de regressão:** Reexecução de `govulncheck -show verbose ./...`.
- **Resultado após correção:** PASS — `Your code is affected by 0 vulnerabilities.`

### `AUDIT-007` — Falhas de validação em idempotência (`IN_PROGRESS`, tamanho/controle), TTL e `mustJSON` silencioso
- **Severidade:** `P2` (Consistência)
- **Arquivo e linha:** `internal/ledger/tx.go:112-153`, `internal/ledger/service.go:352-355` e `1354-1363` (pré-correção)
- **Causa raiz:** (a) se uma chave existisse em estado `!= COMPLETED`, `executeIdempotent` continuava executando `fn`; (b) chaves de idempotência aceitavam strings ilimitadas ou caracteres de controle; (c) `Reserve` não limitava `TTLSeconds` máximo/negativo; (d) `mustJSON` descartava erro de serialização gravando `"{}"`.
- **Impacto:** Possível reexecução indevida em estado anômalo, perda silenciosa de payload em auditoria/outbox e erro de `time.Duration` para TTL extremo.
- **Evidência:** Revisão manual de `tx.go` e `service.go`.
- **Correção implementada:** Retorno de `ErrIdempotencyInProgress` se `Status != "COMPLETED"`, `validateIdempotencyKey` (`<= 255` bytes sem chars de controle), `TTLSeconds` limitado a `[0, 86400]` e `marshalJSONStrict` propagando erros.
- **Teste de regressão:** `TestAuditRegressions_Ledger/AUDIT-007_validates_ttl_idempotency_key_and_in_progress`.
- **Resultado após correção:** PASS.

### `AUDIT-008` — Lacuna de evento no Outbox na captura de reserva e limite irrestrito em `ExpireReservations`
- **Severidade:** `P2` (Consistência de eventos e contenção)
- **Arquivo e linha:** `internal/ledger/service.go:580-644` e `738-745`, `internal/ledger/outbox.go:45-73` (pré-correção)
- **Causa raiz:** `CaptureReservation` emitia `wallet.reservation.captured` sem emitir `ledger.transaction.posted` para a `RESERVATION_CAPTURE` criada; `ExpireReservations` aceitava `limit` arbitrário; `OutboxRelay.DispatchOnce` chamava `publisher.Publish` sem timeout dedicado por evento.
- **Impacto:** Consumidores de replay de transações perdiam capturas de reserva, e um lote gigante ou publisher travado podia segurar locks por tempo indeterminado.
- **Evidência:** Inspeção manual de `CaptureReservation`, `ExpireReservations` e `DispatchOnce`.
- **Correção implementada:** `CaptureReservation` passa a emitir `ledger.transaction.posted` e `wallet.reservation.captured` atomicamente; `ExpireReservations` limita `limit <= 500`; `DispatchOnce` aplica timeout de `5s` por evento e teto de `500` itens por lote.
- **Teste de regressão:** `TestAuditRegressions_Ledger/AUDIT-008_capture_emits_ledger_transaction_posted`.
- **Resultado após correção:** PASS.

### `AUDIT-009` — Panic no startup da API HTTP por conflito de padrões no `http.ServeMux`
- **Severidade:** `P3` (Disponibilidade — crash imediato no boot)
- **Arquivo e linha:** `internal/api/server.go:63-65` (pré-correção)
- **Causa raiz:** As rotas `GET /v1/wallets/by-owner/{owner_id}` e `GET /v1/wallets/{wallet_id}/entries` são ambíguas para o roteador estrito do Go 1.22+ (ambas casam `/v1/wallets/by-owner/entries`), causando `panic` em `NewServer`.
- **Impacto:** Serviço incapaz de inicializar.
- **Evidência:** Panic observado na primeira execução de `go test -race ./...` em `internal/api`.
- **Correção implementada:** Rota alterada para `GET /v1/owners/{owner_id}/wallet` em `server.go` e `api/openapi.yaml`.
- **Teste de regressão:** `TestHTTPEndpointsAndSecurityInvariants` e `TestAuditRegressions_HTTP/AUDIT-009_010_headers_sanitized_errors_and_routes`.
- **Resultado após correção:** PASS.

### `AUDIT-010` — Hardening HTTP, alta cardinalidade OTel, vazamento de erro JSON e bind de portas no Compose
- **Severidade:** `P3` (Disponibilidade / Hardening / Observabilidade)
- **Arquivo e linha:** `internal/api/server.go:94`, `167`, `499`; `docker-compose.yml:18`, `32` (pré-correção)
- **Causa raiz:** (a) Span HTTP usava `r.URL.Path` bruto com UUIDs (explosão de cardinalidade); (b) erro de JSON retornava `err.Error()` bruto expondo nomes internos de structs; (c) `parseLimit` não tinha teto; (d) respostas sem `X-Content-Type-Options` / `X-Frame-Options` / `Cache-Control`; (e) `docker-compose.yml` publicava Postgres e Redis em `0.0.0.0`.
- **Impacto:** Degradação de telemetria, exposição de detalhes internos em erro HTTP e exposição de portas de banco em interfaces de rede.
- **Evidência:** Inspeção manual de `server.go` e `docker-compose.yml`.
- **Correção implementada:** Span com nome fixo `"http.request"` + atributo `http.request.method`, erro JSON sanitizado (`"invalid JSON request body"`), `parseLimit` limitado a `200`/`500`, headers de segurança em todas as respostas e bind `127.0.0.1` no Compose.
- **Teste de regressão:** `TestAuditRegressions_HTTP/AUDIT-009_010_headers_sanitized_errors_and_routes`.
- **Resultado após correção:** PASS.

---

## 3. Fatiamento em Commits Revisáveis (<= 600 linhas)

| Ordem | Commit / PR Slice | Escopo |
|---|---|---|
| 1 | `docs: add financial core research report` | Pesquisa técnica (126 linhas) |
| 2 | `feat(db): add double-entry ledger schema, triggers, and sqlc queries` | Schema + sqlc |
| 3 | `feat(core): implement financial core ledger, outbox, reconciliation, and wallet api` | Núcleo inicial |
| 4 | `fix(ledger): enforce accounting invariants, block reversal chains and system mint abuse` | Fatia 1 Auditoria (400 ins / 50 del) |
| 5 | `fix(api): resolve route conflict, enforce API key authz, harden HTTP, and patch CVE` | Fatia 2 Auditoria (367 ins / 61 del) |
| 6 | `test(...)` | Suíte de testes e `cmd/bench` fatiados |
| 7 | `docs(...)` | Benchmarks, ADR, Riscos, Auditoria e README |

---

## 4. Verificação Pós-Correção

- `mise exec -- go vet ./...`: **APROVADO (0 erros)**
- `mise exec -- go test -race -count=1 ./...`: **APROVADO** (`internal/domain` 1,02s, `internal/api` 3,44s, `internal/ledger` 20,32s)
- **Fuzzing (16 workers, 5s cada):**
  - `FuzzValidateBalancedEntries`: `744.233` execs, **PASS**
  - `FuzzCanonicalRequestHash`: `188.774` execs, **PASS**
  - `FuzzHTTPTransferPayload`: `86.841` execs, **PASS**
- **Semgrep (`91` regras em `46` arquivos):** **0 findings (0 blocking)**
- **govulncheck:** **`0` vulnerabilidades afetando o código**

---

## Estado Final da Auditoria

**`APPROVED_WITH_LIMITATIONS`**

Justificativa objetiva: Todas as falhas P0, P1, P2 e P3 encontradas na revisão manual, nos testes, no `govulncheck` e no Semgrep foram corrigidas, cobertas por testes de regressão e validadas com `go test -race` e PostgreSQL 17 / Redis 8 reais. O estado é `APPROVED_WITH_LIMITATIONS` (em vez de `APPROVED` irrestrito) exclusivamente porque este host local não possui **CodeQL CLI** nem **Docker daemon** instalados, mantendo a execução efetiva do `github/codeql-action` e do `docker compose up` delegada ao pipeline de CI ([`.github/workflows/security-audit.yml`](../../.github/workflows/security-audit.yml)).
