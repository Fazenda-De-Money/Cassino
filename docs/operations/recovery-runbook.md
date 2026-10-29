# Procedimento de Recuperação Operacional (Runbook) — `CORE_ZERO`

---

## 1. Backup Online e Restauração Verificada (SQLite + Manifesto HMAC)

### Criar backup assinado
Via API administrativa (exige `role=admin` e header `X-Admin-StepUp`):
```text
POST /api/v1/admin/backup
Body (opcional): { "destPath": "manual-backup.sqlite" }
```
*Nota (`AUD-007`):* Apenas nomes simples `*.sqlite` são aceitos; arquivos são gravados estritamente dentro de `./backups/`.

### Restaurar e validar integridade
Utilizar `verifyAndRestoreBackup` (`src/security/backup.ts`) ou executar o teste de referência:
```bash
pnpm run verify:backup
```
Etapas executadas automaticamente na restauração (`src/security/backup.ts`):
1. Valida ausência de *path traversal* (`resolveSafeBackupPath`) e proíbe restauração sobre banco ativo ou arquivo já existente (`ACTIVE_DB_RESTORE_FORBIDDEN`).
2. Valida completude estrutural do manifesto JSON e ausência de segredos em claro no artefato.
3. Valida assinatura HMAC-SHA256 do manifesto contra `SecretsManager` (`backup_hmac`).
4. Verifica permissões restritivas (`0600` sem acesso de grupo/outros) no arquivo de backup.
5. Compara SHA-256 em tempo constante (`timingSafeEqual`) e tamanho em bytes.
6. Executa `PRAGMA integrity_check` no backup, copia para destino isolado (`0600`) e valida `verifyLedgerInvariants()`, removendo artefatos parciais em caso de falha.

---

## 2. Recuperação de Webhooks na Dead-Letter Queue (`webhook_dlq`)

1. Listar itens pendentes: `GET /api/v1/admin/dlq` (com `Bearer` admin + `X-Admin-StepUp`).
2. Diagnosticar `error_code` e `reason` (`FORCED_TRANSIENT_FAILURE`, `AMOUNT_MISMATCH`, `CONFLICTING_TERMINAL_STATE`, etc.).
3. Caso a causa seja transiente/corrigida, re-enfileirar com segurança idempotente:
   `POST /api/v1/admin/dlq/:id/replay`
4. O replay marca `status = 'REPLAYED'`, registra `audit_logs` e aciona `WebhookWorker.drain()`, sem risco de crédito duplicado graças a `payment:confirm:<operationId>` no ledger.

---

## 3. Resolução de `RECONCILIATION_REQUIRED`

1. Executar reconciliação three-way: `POST /api/v1/admin/reconciliation/run`.
2. Se for *missed webhook* com valor idêntico ao esperado, o motor promove automaticamente para `CONFIRMED` (`MISSED_WEBHOOK_AUTO_RECONCILED`).
3. Se houver `AMOUNT_MISMATCH` ou `STATE_DIVERGENCE`:
   - Inspecionar histórico em `GET /api/v1/payments/intents/:id` e razão do provedor simulado.
   - Regularizar via transição explícita após verificação manual e re-executar `POST /api/v1/admin/invariants` para garantir `ok: true`.

---

## 4. Abertura de Circuit Breaker de Provedor

- O estado é persistido na tabela `circuit_breakers` (`CLOSED` -> `OPEN` após `CIRCUIT_BREAKER_THRESHOLD` falhas).
- Após `CIRCUIT_BREAKER_OPEN_MS` (padrão `15000 ms`), o circuito passa automaticamente a `HALF_OPEN` na próxima chamada e retorna a `CLOSED` se a sonda obtiver sucesso.

---

## 5. Rotação Emergencial de Segredos (`SecretsManager`)

1. Rotacionar chave via `POST /api/v1/admin/secrets/rotate` com `{ "scope": "webhook:webhook_test", "newKid": "v2" }`.
2. A chave anterior passa automaticamente ao estado `GRACE` (permitindo verificação de webhooks em trânsito) e a nova assume `ACTIVE`.
3. Após janela de transição, revogar a chave antiga via `SecretsManager.revokeKey(scope, oldKid)`.

---

## 6. Contestação de Alertas de Risco (`RiskEngine`)

1. Usuário abre contestação: `POST /api/v1/risk/disputes` (validado contra BOLA — somente próprio usuário ou alerta do próprio usuário).
2. Analista/Admin avalia fila em `GET /api/v1/risk/review-queue`, decide em `POST /api/v1/risk/review-queue/:id/decide` ou resolve contestação em `POST /api/v1/risk/disputes/:id/resolve`.
3. Contestações deferidas (`UPHELD`) e decisões `FALSE_POSITIVE` gravam registro em `risk_false_positives` para calibração futura das 9 regras.
