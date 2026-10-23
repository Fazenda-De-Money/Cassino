# Threat Model Atualizado (STRIDE) — `CORE_ZERO` (Missões 01–04)

> Escopo: Modelo de ameaças consolidado para o ambiente privado simulado (`127.0.0.1`), cobrindo Autenticação/PAM, Double-Entry Ledger, Rodadas Experimentais, Payment Simulator, Webhook Processor/DLQ e Risk Engine.

---

## 1. Fronteiras de Confiança (Trust Boundaries)

1. **Borda Cliente HTTP → API Fastify (`127.0.0.1`):** tráfego não confiável; sujeito a rate-limit, CORS allowlist, `bodyLimit` 64 KiB, validação Zod `.strict()`, filtro de prototype pollution e Bearer token validado no SQLite.
2. **Borda Provedor Simulado → `/api/v1/webhooks/:provider`:** entrada assíncrona externa; exige `X-CoreZero-Signature` validada sobre `rawBody` com `timingSafeEqual` + janela temporal `±300s` + deduplicação por `event_id`.
3. **Borda Operador/Admin → `/api/v1/admin/*` e `/api/v1/risk/*`:** exige `role` autorizado + header `X-Admin-StepUp` HMAC-SHA256 com TTL de 60s e trilha imutável em `audit_logs`.
4. **Isolamento Risk Engine ↔ RoundsService:** fronteira de integridade de jogo — `RoundsService` não importa nem consulta `RiskEngine`; resultados dependem apenas de `server_seed:client_seed:nonce`.

---

## 2. Matriz STRIDE & Mitigações

| Categoria | Ameaça Concreta | Alvo / Ativo | Mitigação Implementada | Risco Residual |
| --- | --- | --- | --- | --- |
| **Spoofing** | Forjar webhook de confirmação de pagamento ou confirmar pagamento diretamente pelo frontend. | `payment_operations`, `ledger_accounts` | HMAC-SHA256 sobre `rawBody` (`timingSafeEqual`), rotação por `kid`, `/confirm-client` bloqueado com `403` + `API_EXPLOIT_ATTEMPT`. | Vazamento do segredo de webhook em runtime exigiria rotação imediata via `/admin/secrets/rotate`. |
| **Spoofing** | Uso de token de sessão roubado ou brute force de credenciais / enumeração de e-mails. | `users`, `sessions` | `scryptSync` + dummy hash no login para inexistentes (`AUD-009`), lockout após 5 falhas, detecção de troca simultânea de IP+UA, revogação imediata no logout. | Ambiente loopback local sem TLS terminando na API (depende de TLS no proxy se exposto em lab remoto). |
| **Tampering** | Alterar saldo histórico no ledger, adulterar manifesto de backup ou injetar chaves `__proto__`. | `ledger_entries`, `audit_logs`, backups | Triggers SQLite `BEFORE UPDATE`/`DELETE` (`append-only`), manifesto de backup assinado com `backup_hmac` + SHA-256 em tempo constante (`AUD-018`), bloqueio de prototype pollution (`400`). | Um usuário local com acesso direto ao arquivo SQLite no SO poderia recriar o banco fora da aplicação. |
| **Tampering** | Alterar resultados de rodadas usando escore de risco ou reter créditos arbitrariamente. | `game_rounds`, `ledger_accounts` | Separação arquitetural verificada por teste automatizado (`src/core/rounds.ts` não importa `src/risk/`). | Nenhum conhecido no código auditado. |
| **Repudiation** | Operador negar ter feito replay de DLQ, rotação de segredo ou decisão de risco. | `audit_logs`, `risk_decisions`, `payment_state_history` | Tabelas append-only com `actor_user_id`, `correlation_id` e timestamp; cadeia de hash SHA-256 no backoffice (`audit_logs`). | Logs JSON emitidos em `stdout` dependem de coleta externa para retenção de longo prazo. |
| **Information Disclosure** | Vazamento de senhas, tokens, assinaturas ou `server_seed` em logs estruturados ou respostas de erro. | `StructuredLogger`, respostas HTTP | Redação recursiva em `src/security/logger.ts`, erro `500` genérico em produção/API, `server_seed` ocultada em `RoundRecord` (`serverSeedHash` exposta). | Backoffice dev/test registra outbox simulada em tabela interna apenas para testes locais. |
| **Denial of Service** | Flood de webhooks inválidos esgotando rate limit de webhooks legítimos ou payload gigante. | `/api/v1/webhooks/:provider`, event loop | Rate limit segregado por `${ip}:${provider}:signed|unsigned` (`AUD-015`), `bodyLimit: 65536` (`413`), `CircuitBreakerStore` persistido + backoff full jitter + `RetryBudget`. | SQLite em modo single-writer (`BEGIN IMMEDIATE`) possui limite natural de throughput sob alta concorrência de escrita. |
| **Elevation of Privilege** | Auto-atribuição de `admin` no signup, BOLA em `idempotency_key` ou `alertId`, path traversal no backup. | `/auth/register`, `/payments/intents`, `/risk/disputes`, `/admin/backup` | Rejeição `403` no signup com `role != player`, validação cross-user `409` (`AUD-003`), validação de dono do alerta (`AUD-008`), restrição de backup a `./backups/*.sqlite` (`AUD-007`), `X-Admin-StepUp`. | Rotas admin do backoffice ainda dependem da ativação da flag `admin_require_mfa` ou `requireMfaStepUp: true` por endpoint. |
