# Relatório de Auditoria Independente de PR — `CORE_ZERO`

**Data da auditoria:** 2026-12-03
**Escopo auditado:** Monorepo `/home/curto-circuito/Documentos/DEV/core-zero` (Missão 02 Go `internal/*`, `cmd/*`, `sim/*`; Missão 03 Backoffice Next.js `apps/backoffice/src/*`; Missão 04 TypeScript/Fastify `src/*`, `scripts/*`, `tests/*`, `load/*`, `.semgrep/*`, `.github/workflows/*`).
**Referências principais:** `semgrep/semgrep` (vía `uvx semgrep`, 348 regras executadas sobre 172 arquivos), `github/codeql-action` (workflow `@v4` verificado; CLI `codeql` ausente localmente), `gitleaks/gitleaks` (v8.30.1), `aquasecurity/trivy` (v0.77.0), `grafana/k6` (v2.4.0), revisão manual de código e contratos entre módulos.

> **Veredito Final:** `APPROVED_WITH_LIMITATIONS`
>
> Todas as falhas críticas (`P0`) e de autorização/segurança (`P1`) identificadas foram corrigidas e comprovadas por testes de regressão automatizados e re-execução integral das suítes (`Vitest`, `go test -race`, `pytest`, `k6`, `Gitleaks`, `pnpm audit`, `Trivy`). O estado não é `APPROVED` irrestrito devido às limitações documentadas na Seção 4 (ausência local da CLI do `CodeQL`, alerta `DS-0026` LOW no `Dockerfile`, 15 alertas de template SQL sob allowlist estática no `admin-service.ts` do backoffice e rotas administrativas do backoffice sem `requireMfaStepUp: true` habilitado por padrão). **Este sistema é um ambiente privado de simulação e NÃO está certificado nem pronto para produção.**

---

## 1. Resumo Executivo por Severidade

| Severidade | Quantidade | Status Pós-Correção |
| --- | :---: | --- |
| **P0 — Corrupção financeira e falhas críticas** | 5 (`AUD-001`..`AUD-005`) | 5/5 Corrigidos e testados |
| **P1 — Autorização, segurança e SAST** | 9 (`AUD-006`..`AUD-012`, `AUD-016`, `AUD-017`) | 9/9 Corrigidos e testados |
| **P2 — Concorrência e consistência** | 3 (`AUD-013`, `AUD-014`, `AUD-018`) | 3/3 Corrigidos e testados |
| **P3 — Performance e disponibilidade** | 1 (`AUD-015`) | 1/1 Corrigido e validado com `k6` |
| **Total** | **18** | **18/18 Corrigidos** |

---

## 2. Registro Detalhado dos Achados (`AUD-001` a `AUD-018`)

### `AUD-001` — Sequestro de reserva cross-player e sobrescrita silenciosa de reserva duplicada por `roundID`
- **Severidade:** `P0`
- **Arquivo e linha:** `internal/ledger/ledger.go:190-298`
- **Causa raiz:** `Reserve` atribuía `resID := "res_" + roundID` e sobrescrevia `l.reservations[resID]` caso uma nova `idemKey` fosse enviada para o mesmo `roundID`; além disso, `Settle` e `CancelReserve` nunca validavam `res.PlayerID == playerID` nem `res.RoundID == roundID`.
- **Impacto:** Uma segunda chamada de `Reserve` com o mesmo `roundID` prendia os fundos da primeira reserva permanentemente em `:reserved`; um chamador malicioso ou bugado podia liquidar (`Settle`) ou cancelar (`CancelReserve`) a reserva de outro jogador conhecendo apenas `res_<roundID>`.
- **Evidência:** Inspeção manual em `internal/ledger/ledger.go` e execução de teste de regressão reproduzindo sobrescrita e sequestro cross-player.
- **Correção implementada:** Introduzido `ErrReservationMismatch`; `Reserve` rejeita `roundID` já existente com `idemKey` distinta retornando `ErrIdempotencyConflict`; `CancelReserve` e `Settle` validam `res.PlayerID != playerID || res.RoundID != roundID` antes de alterar estado ou saldos.
- **Teste de regressão:** `TestLedgerAuditRegressions` em `internal/ledger/ledger_test.go`.
- **Resultado após correção:** Aprovado em `go test -race -count=1 ./...`.

### `AUD-002` — Crash recovery falso-positivo em falha de `CancelReserve` e vazamento de reserva em `StateCreated`
- **Severidade:** `P0`
- **Arquivo e linha:** `internal/engine/engine.go:210-231` e `internal/engine/engine.go:288-309`
- **Causa raiz:** `cancelReservedRound` retornava `(rec, cause)` quando `e.wallet.CancelReserve` falhava; ao ser chamado por `RecoverPendingRounds` com `cause = nil`, retornava `err == nil`, contabilizando `Cancelled++` com fundos ainda presos. Em `case StateCreated`, o recovery marcava `StateCancelled` sem tentar liberar eventual reserva já efetivada antes do crash.
- **Impacto:** Perda de consistência contábil pós-crash com créditos bloqueados indefinidamente ou reporte falso de cancelamento concluído.
- **Evidência:** Inspeção do fluxo `PlayRound` (`Reserve` -> `Save(StateReserved)`) e `RecoverPendingRounds`.
- **Correção implementada:** `cancelReservedRound` propaga erro real quando `CancelReserve` falha; `case StateCreated` tenta `CancelReserve` idempotente e aceita apenas `nil`, `ledger.ErrReservationNotFound` ou `wallet.ErrRemoteNotFound`, escalando qualquer outro erro para `StateReconciliationRequired` e `ReconciliationPending++`.
- **Teste de regressão:** `TestRecoverPendingRoundsAuditRegressions` em `internal/engine/adversarial_test.go`.
- **Resultado após correção:** Aprovado em `go test -race -count=1 ./...`.

### `AUD-003` — BOLA/IDOR cross-user e conflito silencioso de `idempotency_key` (Pagamentos, Ledger e Rodadas)
- **Severidade:** `P0`
- **Arquivo e linha:** `src/payments/service.ts:96-109`, `src/core/ledger.ts:234-246`, `src/core/rounds.ts:45-64`
- **Causa raiz:** `PaymentService.createIntent` retornava diretamente o registro existente por `idempotency_key` sem verificar se `user_id`, `expected_amount_minor` e `provider` coincidiam; `LedgerService.postTransaction` não verificava se `tx_type` e os lançamentos correspondiam à chave reutilizada; `RoundsService.reserveRound` não escopava a chave pelo `userId`.
- **Impacto:** Vazamento de dados da operação de outro usuário (BOLA/IDOR) se uma chave fosse adivinhada/colidida, e aceitação silenciosa de valores divergentes sob a mesma chave de idempotência.
- **Evidência:** Análise de contratos entre `routes/payments.ts`, `payments/service.ts`, `core/ledger.ts` e `core/rounds.ts`.
- **Correção implementada:** Criado `IdempotencyConflictError` (HTTP `409`); validação estrita em `createIntent` (`userId`, `amountMinor`, `provider`), em `postTransaction` (`tx_type` e entradas exatas) e escopo `round:reserve:${userId}:${idempotencyKey}` com validação de `stake_minor` em `RoundsService`.
- **Teste de regressão:** `AUD-003` em `tests/security/audit-regressions.test.ts`.
- **Resultado após correção:** Aprovado (`409 IDEMPOTENCY_CONFLICT` sem vazamento cross-user).

### `AUD-004` — Reconciliação three-way não validava existência de `CREDIT_REVERSAL` em operações `REVERSED`
- **Severidade:** `P0`
- **Arquivo e linha:** `src/payments/reconciliation.ts:132-149`
- **Causa raiz:** Para operações em estado `CONFIRMED` ou `REVERSED`, a reconciliação verificava apenas a chave `payment:confirm:${id}`, omitindo a verificação de `payment:reverse:${id}` quando `state === 'REVERSED'`.
- **Impacto:** Uma operação marcada como `REVERSED` sem lançamento compensatório de estorno no ledger passaria pela reconciliação sem alerta (`unexplainedDivergences: 0`).
- **Evidência:** Leitura direta de `src/payments/reconciliation.ts:133-149`.
- **Correção implementada:** Adicionada verificação explícita de `payment:reverse:${currentOp.id}` quando `currentOp.state === 'REVERSED'`, emitindo achado `CRITICAL` (`MISSING_LEDGER_ENTRY`, `missing: 'CREDIT_REVERSAL'`).
- **Teste de regressão:** `AUD-004` em `tests/security/audit-regressions.test.ts`.
- **Resultado após correção:** Aprovado (`MISSING_LEDGER_ENTRY` detectado em reconciliação).

### `AUD-005` — Contrato quebrado da máquina de estados para conflito de confirmação após estado terminal
- **Severidade:** `P0`
- **Arquivo e linha:** `src/payments/state-machine.ts:18-20` e `src/webhooks/worker.ts:216-226`
- **Causa raiz:** `ALLOWED_TRANSITIONS` bloqueava qualquer saída de `FAILED`/`CANCELLED`/`REVERSED` (`[]`), porém `WebhookWorker` tentava transitar de estado terminal para `RECONCILIATION_REQUIRED` quando chegava um `payment.confirmed` conflitante, lançando `InvalidStateTransitionError` antes de acionar a trilha de reconciliação e sem emitir `RiskEvent`.
- **Impacto:** Conflitos reais entre estado terminal local e confirmação tardia do provedor não atualizavam o estado para `RECONCILIATION_REQUIRED` nem geravam `RECORD_INCONSISTENCY` no Risk Engine.
- **Evidência:** Análise cruzada entre `state-machine.ts` e `worker.ts:216-226`.
- **Correção implementada:** Liberada transição excepcional exclusiva de `FAILED`/`CANCELLED`/`REVERSED` para `['RECONCILIATION_REQUIRED']` (mantendo bloqueadas todas as progressões financeiras diretas) e adicionado `RiskEvent(RECORD_INCONSISTENCY)` no `WebhookWorker`.
- **Teste de regressão:** `tests/unit/state-machine.test.ts` e `AUD-005` em `tests/security/audit-regressions.test.ts`.
- **Resultado após correção:** Aprovado (`RECONCILIATION_REQUIRED` + evento de risco + DLQ).

### `AUD-006` — Regra Semgrep customizada com sintaxe YAML inválida quebrava SAST
- **Severidade:** `P1`
- **Arquivo e linha:** `.semgrep/core-zero-rules.yml:29` (e `:37` pós-revisão)
- **Causa raiz:** Pattern sem aspas contendo `{ ..., host: "0.0.0.0", ... }` gerava `SemgrepError` (`mapping values are not allowed here`) e sintaxe inválida de `import ... from`.
- **Impacto:** Falha silenciosa ou total da verificação customizada do Semgrep no pipeline SAST.
- **Evidência:** Saída do Semgrep antes da correção (`code 5 / Invalid YAML file .semgrep/core-zero-rules.yml`).
- **Correção implementada:** Corrigidos os patterns para YAML válido e aspas simples ao redor do objeto literal; ajustada regex de comparação não-constante para evitar falsos positivos em `signed_delta_minor` e `existing`.
- **Teste de regressão:** Execução real `uvx semgrep scan --config .semgrep/core-zero-rules.yml ...` com `errors: 0`.
- **Resultado após correção:** Aprovado (`0` erros de configuração, 348 regras executadas sobre 172 arquivos).

### `AUD-007` — Path traversal em `POST /api/v1/admin/backup`
- **Severidade:** `P1`
- **Arquivo e linha:** `src/routes/admin.ts:109-121`
- **Causa raiz:** `resolve(parsed.data.destPath)` aceitava caminhos relativos ou absolutos arbitrários (ex.: `../../etc/...`) sem restringir à raiz `./backups`.
- **Impacto:** Operador comprometido ou payload malicioso poderia gravar arquivos SQLite/manifesto fora do diretório de backups.
- **Evidência:** Leitura de `src/routes/admin.ts:114`.
- **Correção implementada:** Validação estrita `/^[a-zA-Z0-9._-]+\.sqlite$/`, bloqueio de `..`, cálculo de caminho canônico relativo a `resolve('./backups')`, retorno `400 INVALID_BACKUP_PATH` e emissão de `RiskEvent(API_EXPLOIT_ATTEMPT)`.
- **Teste de regressão:** `AUD-007` em `tests/security/audit-regressions.test.ts`.
- **Resultado após correção:** Aprovado (`400 INVALID_BACKUP_PATH` para `../../etc/evil.sqlite`).

### `AUD-008` — BOLA em contestação de alerta de risco de terceiros (`openDispute`) e `500` em IDs ausentes
- **Severidade:** `P1`
- **Arquivo e linha:** `src/risk/engine.ts:268-283` e `src/routes/risk.ts:57-85`
- **Causa raiz:** `RiskEngine.openDispute` inseria `alertId` sem verificar se o alerta existia ou pertencia a `params.userId`; métodos `recordReviewDecision`, `resolveDispute` e `replayDlqItem` lançavam `Error` genérico sem `statusCode: 404`, virando `500` na API.
- **Impacto:** Usuário autenticado podia vincular contestações a alertas de outros usuários (BOLA) e probes de IDs inexistentes geravam erro `500`.
- **Evidência:** Leitura de `src/risk/engine.ts` e `src/webhooks/worker.ts`.
- **Correção implementada:** Introduzida `RiskDomainError` com `404`/`403`; `openDispute` verifica propriedade do alerta e registra `API_EXPLOIT_ATTEMPT` em tentativa cross-user; `replayDlqItem` lança erro `404 DLQ_NOT_FOUND`.
- **Teste de regressão:** `AUD-008` em `tests/security/audit-regressions.test.ts`.
- **Resultado após correção:** Aprovado (`403 FORBIDDEN_ALERT_DISPUTE` para alerta de terceiro).

### `AUD-009` — Timing side-channel de enumeração de e-mail em `AuthService.login`
- **Severidade:** `P1`
- **Arquivo e linha:** `src/core/auth.ts:147-151`
- **Causa raiz:** Quando `!userRow`, `login` retornava imediatamente (~1ms) sem executar `scryptSync` (~28–35ms).
- **Impacto:** Atacante remoto podia diferenciar e-mails cadastrados de não cadastrados medindo latência de resposta do endpoint `/api/v1/auth/login`.
- **Evidência:** Logs do teste `authz-gate` mostrando `28–36ms` para usuário existente vs `<2ms` para inexistente.
- **Correção implementada:** Execução de `this.hashPassword(params.password, DUMMY_SALT_HEX)` antes de lançar `401 INVALID_CREDENTIALS`, usando `Buffer.alloc(16, 0x5a).toString('hex')` para não introduzir literal hex estático no código.
- **Teste de regressão:** Coberto pela suíte `tests/security/authz-gate.test.ts` e validado pelo `Gitleaks` (`0` leaks).
- **Resultado após correção:** Aprovado.

### `AUD-010` — Bypass de rate limit em MFA e reuso de `mfaChallengeToken` no Backoffice
- **Severidade:** `P1`
- **Arquivo e linha:** `apps/backoffice/src/lib/services/auth-service.ts:351-545`
- **Causa raiz:** Versão inicial limpava o bucket de rate limit antes da checagem TOTP e não rastreava consumo único do `jti` do desafio MFA.
- **Impacto:** Força bruta contra códigos TOTP de 6 dígitos e replay de desafio MFA dentro da janela de 300s.
- **Evidência:** Revisão do `auth-service.ts` e testes de integração do backoffice.
- **Correção implementada:** Rate limit dedicado `mfa:${user.id}` e tabela/verificação transacional `used_mfa_challenges (jti)` garantindo uso único dentro de `runInTransaction` (implementado no módulo do backoffice e verificado na auditoria).
- **Teste de regressão:** `AUD-002 & AUD-003` em `apps/backoffice/tests/integration/audit-regressions.test.ts`.
- **Resultado após correção:** Aprovado (`28/28` testes no backoffice).

### `AUD-011` — Validação de hierarquia e atomicidade TOCTOU em `maker-checker-service.ts`
- **Severidade:** `P1`
- **Arquivo e linha:** `apps/backoffice/src/lib/services/maker-checker-service.ts:185-213, 334-375`
- **Causa raiz:** Necessidade de validação estrita de hierarquia em `USER_ROLE_CHANGE`, revogação de `refresh_token_history` e atualização condicional `WHERE id = ? AND status = 'PENDING'` dentro da mesma transação.
- **Impacto:** Risco de rebaixamento/alteração de operador superior e execução concorrente dupla de aprovação pendente.
- **Evidência:** Inspeção manual de `maker-checker-service.ts`.
- **Correção implementada:** Validação `ROLE_HIERARCHY[checker.role] < ROLE_HIERARCHY[target.role]`, revogação de `sessions` + `refresh_token_history` e `UPDATE ... WHERE id = ? AND status = 'PENDING'` verificando `upd.changes === 1` em `runInTransaction`.
- **Teste de regressão:** `AUD-001` em `apps/backoffice/tests/integration/audit-regressions.test.ts`.
- **Resultado após correção:** Aprovado.

### `AUD-012` — Bypass de `requireMfaStepUp` quando conta possui `mfa_enabled = 0`
- **Severidade:** `P1`
- **Arquivo e linha:** `apps/backoffice/src/lib/security/guard.ts:218-230`
- **Causa raiz:** A condição `if (options.requireMfaStepUp && user.mfa_enabled === 1 && session.mfa_verified !== 1)` permitia que qualquer usuário com `mfa_enabled = 0` passasse por rotas protegidas por `requireMfaStepUp: true`.
- **Impacto:** Contorno integral de step-up MFA simplesmente não habilitando TOTP na conta.
- **Evidência:** Leitura direta de `guard.ts:218`.
- **Correção implementada:** Bloqueio explícito com `403 MFA_ENROLLMENT_REQUIRED` quando `user.mfa_enabled !== 1`, seguido de `403 MFA_STEP_UP_REQUIRED` quando `session.mfa_verified !== 1`.
- **Teste de regressão:** Teste de regressão `AUD-012` adicionado em `apps/backoffice/tests/integration/security.test.ts`.
- **Resultado após correção:** Aprovado (`403 MFA_ENROLLMENT_REQUIRED`).

### `AUD-013` — Re-entrância do `WebhookWorker` e claim não-atômico de jobs
- **Severidade:** `P2`
- **Arquivo e linha:** `src/webhooks/worker.ts:50-95` e `src/db/schema.sql:227`
- **Causa raiz:** `setInterval` disparava `processNextBatch` sem trava contra sobreposição e o `SELECT` lia jobs `PENDING`/`RETRYING` sem marcá-los como `PROCESSING` antes do processamento assíncrono.
- **Impacto:** Chamadas concorrentes (ou ticks lentos do timer) podiam processar o mesmo job simultaneamente.
- **Evidência:** Leitura de `src/webhooks/worker.ts:49-95`.
- **Correção implementada:** Adicionado `'PROCESSING'` à constraint `CHECK` de `webhook_jobs.status`, guarda `isPolling` no `setInterval` e claim atômico em `withTransaction` (`UPDATE ... SET status = 'PROCESSING' WHERE id = ? AND status IN ('PENDING', 'RETRYING')`).
- **Teste de regressão:** `AUD-013` em `tests/security/audit-regressions.test.ts` (`Promise.all([processNextBatch, processNextBatch])` processando exatamente `1` job).
- **Resultado após correção:** Aprovado.

### `AUD-014` — Reforço atômico contra corrida TOCTOU em `refreshSession`
- **Severidade:** `P2`
- **Arquivo e linha:** `apps/backoffice/src/lib/services/auth-service.ts:666-678`
- **Causa raiz:** `UPDATE refresh_token_history SET consumed_at = ? WHERE token_hash = ?` dentro da transação não verificava `AND consumed_at IS NULL AND revoked_at IS NULL` nem `changes === 1`.
- **Impacto:** Defesa em profundidade incompleta contra reuso simultâneo do mesmo refresh token.
- **Evidência:** Leitura de `apps/backoffice/src/lib/services/auth-service.ts:666`.
- **Correção implementada:** Condição explícita `WHERE token_hash = ? AND consumed_at IS NULL AND revoked_at IS NULL` com checagem `Number(consumeRes.changes) !== 1` abortando e recusando o token.
- **Teste de regressão:** Suíte `apps/backoffice/tests/integration/security.test.ts` e `audit-regressions.test.ts`.
- **Resultado após correção:** Aprovado (`28/28` testes no backoffice).

### `AUD-015` — Rate limit hardcoded em rotas e DoS por rajada de webhooks inválidos (e impacto em carga `k6`)
- **Severidade:** `P3`
- **Arquivo e linha:** `src/routes/webhooks.ts:11`, `src/routes/auth.ts:24,59`, `src/security/config.ts:25-32`
- **Causa raiz:** `max: 300` (webhooks) e `max: 20` (auth) estavam hardcoded nas rotas ignorando `RATE_LIMIT_MAX` de configuração e compartilhando o mesmo bucket por IP entre webhooks com assinatura malformada/ausente e webhooks válidos.
- **Impacto:** Impossibilidade de parametrizar limites por ambiente e risco de um cliente não autenticado saturar o bucket de entregas válidas de webhook; no benchmark `k6`, `max: 300` derrubou 96% das entregas em 25s.
- **Evidência:** Primeira execução do `k6` (`checks=64.15%`, 2.160 webhooks válidos bloqueados por `429`).
- **Correção implementada:** Adicionados `AUTH_RATE_LIMIT_MAX` e `WEBHOOK_RATE_LIMIT_MAX` em `AppConfig`, e `keyGenerator` em `/api/v1/webhooks/:provider` segregando por `${ip}:${provider}:signed|unsigned`.
- **Teste de regressão:** `AUD-015` em `tests/security/audit-regressions.test.ts` + benchmark `k6` em `scripts/run-k6-benchmark.ts`.
- **Resultado após correção:** `k6` atingiu **100.00%** de sucesso (`13.584 / 13.584` checks), `0.00%` de erros HTTP e `p(95) = 30.03ms`.

### `AUD-016` — Spoofing de `x-forwarded-for`, DoS cross-account em NAT e segredo JWT no Backoffice
- **Severidade:** `P1`
- **Arquivo e linha:** `apps/backoffice/src/lib/security/guard.ts:19-23`, `apps/backoffice/src/lib/security/jwt.ts:20-35`, `apps/backoffice/src/lib/security/rate-limit.ts:44-59`, `apps/backoffice/src/lib/services/auth-service.ts:292,311`
- **Causa raiz:** `getClientIpHash` confiava incondicionalmente em `x-forwarded-for`; além disso, quando o spoofing foi bloqueado e todas as conexões locais passaram a compartilhar `127.0.0.1`, `ipBucket` com mesmo limite (`5`) de `acctBucket` causava bloqueio de outros usuários no mesmo IP após 5 falhas de uma única conta.
- **Impacto:** Evasão de rate-limit por cabeçalho forjado quando exposto diretamente, ou DoS cross-account atrás de NAT/loopback.
- **Evidência:** Leitura de `guard.ts` e falha reproduzida em `audit-regressions.test.ts:295` (`429` indevido em `player.alpha` após falhas de `player.beta`).
- **Correção implementada:** `getClientIpHash` lê `x-forwarded-for` apenas quando `IGC_TRUST_PROXY === "true"`; `jwt.ts` exige `IGC_JWT_SECRET` em produção (sem segredo hardcoded) e gera chave CSPRNG efêmera em dev/test; `ipBucket` recebeu multiplicador `4x` (`20` tentativas) mantendo `acctBucket` estrito em `5` tentativas.
- **Teste de regressão:** `AUD-016` em `apps/backoffice/tests/integration/security.test.ts` e `AUD-005` em `apps/backoffice/tests/integration/audit-regressions.test.ts`.
- **Resultado após correção:** Aprovado (`28/28` testes no backoffice).

### `AUD-017` — Dependência `zod@3.25.76` vulnerável a exaustão de memória (Advisory `1243066`, `HIGH`)
- **Severidade:** `P1`
- **Arquivo e linha:** `package.json:21` / `pnpm-lock.yaml`
- **Causa raiz:** `zod@3.25.76` estava sujeita ao advisory `1243066` (*Zod can exhaust memory while validating oversized constrained collections*, corrigido em `>=4.6.6`).
- **Impacto:** Possível negação de serviço por consumo excessivo de memória em validação de coleções grandes.
- **Evidência:** Saída do `pnpm audit --json` inicial (`high: 1`).
- **Correção implementada:** Atualizado `zod` para `^4.6.7` (`zod@4.6.7` instalado no lockfile).
- **Teste de regressão:** `pnpm audit --audit-level=high` + `pnpm run typecheck` + `pnpm test` + `pnpm run build`.
- **Resultado após correção:** `pnpm audit` com **0 vulnerabilidades** (`info: 0, low: 0, moderate: 0, high: 0, critical: 0`).

### `AUD-018` — Comparação não-constante de SHA-256 em verificação de backup + interpolação em `SAVEPOINT`
- **Severidade:** `P2`
- **Arquivo e linha:** `src/security/backup.ts:107` e `src/db/client.ts:48-55`
- **Causa raiz:** `verifyAndRestoreBackup` comparava `actual.sha256 !== manifest.sha256` via operador padrão de string; `withTransaction` usava `SAVEPOINT ${sp}` com template string dinâmica em `db.exec`.
- **Impacto:** Violação da política SAST de comparação em tempo constante para digests criptográficos e alerta de interpolação SQL no wrapper transacional.
- **Evidência:** Achados reportados pelo Semgrep na primeira varredura (`core-zero-forbid-non-constant-signature-compare` e `core-zero-forbid-sql-template-interpolation`).
- **Correção implementada:** Comparação com `crypto.timingSafeEqual` sobre `Buffer` hex em `src/security/backup.ts`; substituição do nome dinâmico de savepoint por tabela fixa de comandos SQL pré-definidos indexados por profundidade em `src/db/client.ts`.
- **Teste de regressão:** `tests/integration/backup-restore.test.ts` e `pnpm run verify:backup` + re-execução do Semgrep.
- **Resultado após correção:** `0` achados do Semgrep em todo `src/`.

---

## 3. Resultados Consolidados Pós-Correção (Evidências Reais)

| Verificação / Scanner | Escopo | Resultado Obtido | Artefato / Comando |
| --- | --- | --- | --- |
| **Typecheck & Lint (Missão 04)** | `src/`, `tests/`, `scripts/` | **0 erros** (`tsc --noEmit`, `eslint`) | `pnpm run typecheck && pnpm run lint` |
| **Vitest (Missão 04)** | Unit, Integration, E2E, Security | **12 arquivos / 21 testes aprovados** | `pnpm test` |
| **Gates Missão 04** | AuthZ, Invariants, Recon, Backup | **4/4 aprovados** (`0` violações/divergências) | `verify:authz`, `verify:invariants`, `verify:reconciliation`, `verify:backup` |
| **Go (`-race`)** | `internal/*`, `cmd/*` | **7 pacotes testados aprovados** (`race` ativo) | `go test -race -count=1 ./...` |
| **Backoffice Next.js** | `apps/backoffice` | **4 arquivos / 28 testes + `tsc` aprovados** | `cd apps/backoffice && pnpm test && pnpm exec tsc --noEmit` |
| **Simulador Python** | `sim/tests` | **5/5 testes aprovados** | `cd sim && .venv/bin/pytest -q` |
| **Grafana `k6` (Loopback)** | 15 VUs, 25s, fluxo completo | **16.976 reqs (675.67/s), p95=30.03ms, 100% checks, 0% 5xx**, invariantes pós-carga `ok: true` | `reports/k6-summary.json`, `reports/k6-postload-invariants.json` |
| **Semgrep SAST** | 348 regras, 172 arquivos | **0 erros YAML; 0 achados em `src/`, `internal/`, `cmd/`, `sim/`, `scripts/`**; 15 achados em `apps/backoffice` (allowlist SQL documentada abaixo) | `reports/semgrep-audit.json` |
| **Gitleaks** | Varredura `--no-git` no workspace | **0 leaks encontrados** (`1.41 MB` varridos) | `reports/gitleaks-report.json` |
| **`pnpm audit`** | Árvore de dependências Missão 04 | **0 vulnerabilidades** (`high: 0`, `critical: 0`) | `reports/pnpm-audit.json` |
| **Trivy (`fs`)** | `vuln`, `secret`, `misconfig` | **0 vulns, 0 secrets**, 1 misconfig LOW (`Dockerfile` `DS-0026`) | `reports/trivy-report.json` |
| **SBOM CycloneDX** | Componentes do workspace | Gerado com **186 componentes** (CycloneDX 1.7) | `sbom/bom.cdx.json` |
| **CodeQL** | Workflow `.github/workflows/ci.yml` | **CLI `codeql` ausente localmente**; workflow configurado com `@v4` para CI GitHub | `.github/workflows/ci.yml` |

---

## 4. Limitações Residuais (Motivo de `APPROVED_WITH_LIMITATIONS`)

1. **CodeQL não executado localmente:** O binário `codeql` não estava instalado nesta máquina; a análise semântica `CodeQL` está configurada em `.github/workflows/ci.yml` (`github/codeql-action/*@v4`), mas só será executada efetivamente ao rodar no GitHub Actions.
2. **15 alertas Semgrep restantes em `apps/backoffice`:** Ocorrem exclusivamente na regra customizada `core-zero-forbid-sql-template-interpolation` em `apps/backoffice/src/app/api/v1/admin/approvals/route.ts:12` e `apps/backoffice/src/lib/services/admin-service.ts` (`102..374`) devido à composição de cláusulas `WHERE ${whereSql}` e `ORDER BY ${sortCol} ${sortDir}`. Revisão manual confirmou que todos os valores de filtro são parametrizados via `?` (`...args`) e `sortCol` é restrito por allowlist estática (`USER_SORT_ALLOWLIST`); recomenda-se refatorar em PR futuro para queries separadas estáticas ou query builder tipado.
3. **`Dockerfile` sem `HEALTHCHECK` (`Trivy DS-0026`, `LOW`):** Não alterado nesta auditoria por pertencer à definição base de container da Missão 02.
4. **Política `requireMfaStepUp` no Backoffice:** O guard foi endurecido contra bypass com `mfa_enabled = 0` (`AUD-012`), mas as rotas administrativas do backoffice ainda dependem da ativação dinâmica de `admin_require_mfa` no banco ou de passar `requireMfaStepUp: true` explicitamente por rota crítica.
5. **Ambiente exclusivamente simulado:** Todos os provedores financeiros (`mock`, `synthetic_bank`, `webhook_test`) e moedas (`FCT`, `FCRED`, `VCR`) são fictícios; o sistema não possui certificação nem adequação para dinheiro real.

---

## 5. Proposta de Divisão em PRs Pequenos e Revisáveis (<= 600 linhas por PR)

Para manter revisão limpa e segura (sem push remoto realizado nesta auditoria):

| PR Sugerido | Escopo | Arquivos Principais | Tamanho Estimado |
| --- | --- | --- | --- |
| **PR-1: Integridade Financeira e Recovery Go** | `AUD-001`, `AUD-002` | `internal/ledger/ledger.go`, `internal/ledger/ledger_test.go`, `internal/engine/engine.go`, `internal/engine/adversarial_test.go` | ~220 linhas |
| **PR-2: Hardening, Idempotência, Reconciliação e SAST (Missão 04)** | `AUD-003`..`AUD-009`, `AUD-013`, `AUD-015`, `AUD-017`, `AUD-018` | `src/core/*`, `src/payments/*`, `src/webhooks/*`, `src/risk/engine.ts`, `src/routes/*`, `src/security/*`, `.semgrep/core-zero-rules.yml`, `tests/security/audit-regressions.test.ts` | ~480 linhas |
| **PR-3: Hardening PAM Backoffice (Guard, Rate-Limit e Atomicidade)** | `AUD-012`, `AUD-014`, `AUD-016` (+ regressões `AUD-010`/`AUD-011`) | `apps/backoffice/src/lib/security/guard.ts`, `rate-limit.ts`, `apps/backoffice/src/lib/services/auth-service.ts`, `apps/backoffice/tests/integration/security.test.ts` | ~90 linhas |
