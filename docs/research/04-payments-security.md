# Pesquisa Técnica Obrigatória — Missão 04: Pagamentos, Risco & Segurança

> **Escopo e Limitação:** Esta pesquisa fundamenta o ambiente privado de simulação `CORE_ZERO` (créditos fictícios `FCT`, zero dinheiro real, zero provedores financeiros ativos). Os controles descritos não substituem auditoria independente nem certificação PCI-DSS/SOC2/ASVS para uso produtivo.

---

## 1. Análise das 9 Referências Obrigatórias

### 1.1 `OWASP/CheatSheetSeries`
- **O que é:** Coleção normativa de guias práticos mantida pela OWASP para engenharia segura de aplicações.
- **Guias-chave estudados:**
  - *Webhook Security Cheat Sheet:* verificação HMAC sobre corpo bruto (*raw body bytes*) antes de qualquer parsing JSON; comparação em tempo constante (`timingSafeEqual`); validação de timestamp com janela curta (3–5 min) contra replay; deduplicação por `event_id` único persistido; ACK rápido (`202 Accepted`) seguido de processamento assíncrono em fila; confirmação *out-of-band* no provedor quando houver dúvida de estado.
  - *REST Security & Input Validation Cheat Sheets:* validação estrita por schema (allowlist, rejeição de campos desconhecidos `.strict()`), limite rígido de tamanho de payload (`413`), Content-Type explícito, proteção contra *mass assignment* e *prototype pollution*.
  - *Logging Cheat Sheet:* redação de segredos, tokens, credenciais e assinaturas antes de gravar logs; uso de identificadores de correlação sem expor dados sensíveis.
  - *Secrets Management & Authentication/Brute Force Prevention:* segregação de chaves por escopo/ambiente, rotação sem downtime com janelas de transição (`ACTIVE`/`GRACE`/`REVOKED`), hashing lento resistente a GPU (`scrypt`/`argon2id`) e lockout progressivo.

### 1.2 `OWASP/ASVS` (v4.0.3 e v5.0)
- **O que é:** Padrão de verificação de segurança de aplicações (níveis L1, L2, L3) usado como linha de base para arquitetura e testes automatizados.
- **Capítulos relevantes (v4.0.3 → v5.0):**
  - **V2 / Autenticação:** armazenamento seguro de senhas (`scrypt`), proteção contra força bruta, invalidação de sessões e detecção de roubo/reuso de token.
  - **V4 / Controle de Acesso:** negação por padrão, verificação de autorização em todo endpoint administrativo, proteção contra escalação de privilégio e *step-up authentication* para ações críticas.
  - **V7 / Logs e Monitoramento:** eventos de segurança estruturados e imutáveis sem vazamento de segredos.
  - **V11 / Lógica de Negócio:** integridade de máquina de estados (proibir saltos ilegais como `CREATED -> REVERSED`), proteção contra race conditions e replay em operações financeiras.
  - **V13 / APIs e Webhooks:** validação de fronteira, headers de segurança, CORS restritivo, rate limiting e fronteira de confiança rigorosa entre frontend (não confiável) e callbacks assinados do provedor.

### 1.3 `stripe/stripe-mock`
- **O que é:** Servidor HTTP mock oficial mantido pela Stripe baseado na especificação OpenAPI, com validação de parâmetros e tokens especiais (ex.: simular declínio/erro 500).
- **Lições aplicadas ao `CORE_ZERO`:**
  - Útil para validar contratos e códigos de erro determinísticos, porém **stateless** para fluxos assíncronos complexos, atrasos variáveis, entregas duplicadas/fora de ordem e reconciliação de razão bancária.
  - Por isso, no `CORE_ZERO`, `MockPaymentProvider` estende o modelo com estado persistido em memória controlada e flags determinísticas de cenário (timeout, falha temporária N vezes, falha definitiva, divergência de valor, indisponibilidade).

### 1.4 `wiremock/wiremock`
- **O que é:** Servidor HTTP programável com suporte a *stateful scenarios* (máquina de estados de stubs), *fault injection* (latência fixa/aleatória, TCP reset, HTTP 5xx) e *post-serve actions* para disparar webhooks.
- **Lições aplicadas ao `CORE_ZERO`:**
  - Modelagem explícita de cenários com estado (`SyntheticBankProvider` simula ciclo `PENDING -> PROCESSING -> CONFIRMED`, atrasos configuráveis e razão bancária independente).
  - Geração ativa de entregas webhook reproduzíveis (`WebhookTestProvider`) para exercitar assinatura válida, assinatura inválida, timestamp expirado, duplicidade, fora de ordem e divergência de valores sem dependência de rede externa.

### 1.5 `semgrep/semgrep`
- **O que é:** Analisador estático (SAST) baseado em AST e fluxo de dados leve com regras YAML declarativas e saída SARIF.
- **Lições aplicadas ao `CORE_ZERO`:**
  - Além do ruleset genérico (`p/security-audit` / `p/typescript`), permite codificar **invariantes arquiteturais do domínio** em `.semgrep/core-zero-rules.yml`: proibição de SDKs financeiros reais (`stripe`, `mercadopago`, etc.), proibição de comparação `===` em assinaturas HMAC (exigindo `timingSafeEqual`), proibição de bind `0.0.0.0`, CORS wildcard e SQL interpolado.

### 1.6 `github/codeql-action`
- **O que é:** Motor semântico de análise de código (CodeQL v4 sobre Node 24 no GitHub Actions) que constrói um banco relacional do código para detectar *taint tracking* entre fontes não confiáveis e *sinks* sensíveis.
- **Lições aplicadas ao `CORE_ZERO`:**
  - Configurado em `.github/workflows/ci.yml` com `github/codeql-action/init@v4`, `autobuild@v4` e `analyze@v4` (`queries: security-and-quality`, `languages: javascript-typescript`) complementando o Semgrep na detecção de fluxos multi-função.

### 1.7 `gitleaks/gitleaks`
- **O que é:** Scanner de segredos que inspeciona working tree e todo o histórico de commits Git usando regex e entropia configuráveis em `.gitleaks.toml`.
- **Lições aplicadas ao `CORE_ZERO`:**
  - Garante que nenhuma credencial real ou chave acidental entre no histórico. Placeholders de simulação usam prefixo explícito `sim_only_` e testes geram segredos efêmeros em tempo de execução via `crypto.randomBytes`.

### 1.8 `aquasecurity/trivy`
- **O que é:** Scanner unificado de vulnerabilidades em dependências/arquivos (`trivy fs`), configurações incorretas (IaC/Dockerfiles), segredos e gerador de SBOM CycloneDX/SPDX.
- **Lições aplicadas ao `CORE_ZERO`:**
  - Executado localmente e no CI para bloquear vulnerabilidades `HIGH`/`CRITICAL` nas dependências Node/npm e gerar o inventário SBOM em `sbom/bom.cdx.json` no formato CycloneDX.

### 1.9 `grafana/k6`
- **O que é:** Ferramenta de teste de carga em JavaScript/Go com suporte a cenários concorrentes, métricas de percentil (`p95`, `p99`) e `thresholds` que falham o pipeline automaticamente.
- **Lições aplicadas ao `CORE_ZERO`:**
  - `load/k6/core-zero-load.js` exercita concorrência real sobre loopback (`127.0.0.1`) cobrindo autenticação, criação de intents, webhooks assinados válidos, duplicatas idempotentes, webhooks inválidos (`401`), rodadas experimentais e consulta ao ledger, validando invariantes contábeis após o teste de carga.

---

## 2. Investigação dos 14 Tópicos Técnicos

### 2.1 Payment Orchestration
A orquestração separa claramente:
1. **Intenção de Pagamento (`payment_operations`)**: criada autenticada pelo usuário, com `idempotency_key`, valor esperado (`expected_amount_minor` em unidades inteiras menores) e moeda fictícia única (`FCT`).
2. **Provedor Simulado (`PaymentProvider`)**: interface abstrata com flag imutável `isSimulated = true` e guarda de execução `assertSimulatedProvider`.
3. **Confirmação exclusiva pelo servidor**: o frontend nunca pode confirmar ou creditar uma operação. Qualquer tentativa em endpoint cliente resulta em `403 Forbidden` + evento no Risk Engine.

### 2.2 Payment State Machines
Uma operação possui exatamente os 8 estados definidos:
- `CREATED` → `PENDING` | `PROCESSING` | `CONFIRMED` | `FAILED` | `CANCELLED` | `RECONCILIATION_REQUIRED`
- `PENDING` → `PROCESSING` | `CONFIRMED` | `FAILED` | `CANCELLED` | `RECONCILIATION_REQUIRED`
- `PROCESSING` → `CONFIRMED` | `FAILED` | `RECONCILIATION_REQUIRED`
- `CONFIRMED` → `REVERSED` | `RECONCILIATION_REQUIRED`
- `RECONCILIATION_REQUIRED` → `CONFIRMED` | `FAILED` | `REVERSED` | `CANCELLED`
- Estados terminais sem progressão normal: `FAILED`, `CANCELLED`, `REVERSED`.

Toda transição registra trilha *append-only* em `payment_state_history` com `from_state`, `to_state`, `reason`, `actor` e `correlation_id`.

### 2.3 Webhook Signature Verification
- Header canônico: `X-CoreZero-Signature: t=<unix_sec>,v1=<hmac_sha256_hex>,kid=<key_id>`.
- Entrada assinada: `${timestamp}.${rawBodyBuffer.toString('utf8')}`.
- O parser HTTP do Fastify preserva `request.rawBody: Buffer` antes de `JSON.parse`.
- A comparação usa `crypto.timingSafeEqual` sobre buffers de mesmo tamanho; qualquer divergência de tamanho ou HMAC retorna `401` antes de tocar fila ou banco de eventos.

### 2.4 Replay Protection
Dupla camada complementar:
1. **Janela Temporal:** `|nowSec - timestamp| <= 300s` (configurável). Mensagens antigas ou com timestamp muito no futuro são rejeitadas com `401`.
2. **Unicidade de Evento:** `event_id` persistido como `PRIMARY KEY` em `webhook_events`. Reenvio do mesmo `event_id` dentro da janela não reexecuta efeitos colaterais (retorna `200 duplicate_ignored` e incrementa métrica de duplicidade no Risk Engine).

### 2.5 Idempotent Event Processing
- **Persist-before-process:** o evento assinado válido e a criação do `webhook_jobs` ocorrem atomicamente em uma única transação `BEGIN IMMEDIATE` antes de responder `202 Accepted`.
- **Idempotência ponta a ponta:** a chave `payment:confirm:${operationId}` (e `payment:reverse:${operationId}`) é gravada em `ledger_transactions.idempotency_key` (`UNIQUE`). Mesmo que um job seja reexecutado após queda ou replay de DLQ, o ledger nunca gera lançamento duplo.
- **Mesma chave em retries:** chamadas ao provedor reutilizam a mesma `idempotencyKey` lógica em todas as tentativas.

### 2.6 Transaction Reconciliation (Three-Way)
A reconciliação cruza 3 fontes independentes:
1. Estado local (`payment_operations`).
2. Razão independente do provedor simulado (`provider.listOperations()`).
3. Livro-razão de partidas dobradas (`ledger_transactions` + `verifyLedgerInvariants()`).

Detecta e trata:
- `MISSED_WEBHOOK`: provedor mostra `CONFIRMED` com valor idêntico enquanto local ainda está `CREATED`/`PENDING`/`PROCESSING` → promove estado e credita atomicamente com idempotência.
- `AMOUNT_MISMATCH`: divergência de valor → move para `RECONCILIATION_REQUIRED` + alerta de risco.
- `STATE_DIVERGENCE`: estados incompatíveis (ex.: local `CONFIRMED`, provedor `FAILED`) → move para `RECONCILIATION_REQUIRED`.
- `MISSING_LEDGER_ENTRY` / `LEDGER_INVARIANT_VIOLATION`: falha crítica que bloqueia gate de conclusão e gera achado de severidade `CRITICAL`.

### 2.7 Risk Scoring Explicável
- Modelo aditivo transparente com janela deslizante por regra: cada disparo gera um `risk_event` com `rule_code`, `weight`, `evidence_json` e explicação legível em pt-BR.
- O score total (`0–100`) é calculado deterministicamente somando pesos com teto por regra e acompanhado por `factors[]` (contribuição de cada regra), banda (`LOW` `<25`, `MEDIUM` `25–49`, `HIGH` `50–74`, `CRITICAL` `>=75`).
- Decisões humanas, contestações e falsos positivos são persistidos em tabelas próprias sem interferir no RNG/execução de rodadas nem reter créditos arbitrariamente.

### 2.8 Account Takeover (ATO) Detection
- Detecção de múltiplas falhas de login (`MULTIPLE_AUTH_FAILURES`) com bloqueio temporário por conta.
- Monitoramento de mutação abrupta de contexto na mesma sessão (`ABNORMAL_SESSION_CHANGE`: troca simultânea de IP e User-Agent/fingerprint).
- Detecção de apresentação de token já revogado (`ABNORMAL_TOKEN_USAGE`), disparando alerta imediato de possível comprometimento de sessão.

### 2.9 Velocity Checks
- Rate limiting na borda HTTP (`@fastify/rate-limit` por IP/rota) acoplado a regra `EXCESSIVE_REQUESTS` no Risk Engine.
- Detecção de rajadas de eventos duplicados ou criação excessiva de intenções (`DUPLICATE_OPERATIONS`) em janela curta.

### 2.10 Secrets Management
- Segregação explícita por escopo (`session_pepper`, `admin_stepup`, `backup_hmac`, `webhook:<provider>`).
- Suporte a múltiplas chaves simultâneas por escopo (`ACTIVE`, `GRACE`, `REVOKED`) identificadas por `kid`, permitindo rotação zero-downtime sem invalidação abrupta de webhooks em trânsito.
- Nenhum segredo em claro é gravado em `secret_keys` (apenas `fingerprint_sha256`) nem em logs (redação recursiva automática).

### 2.11 Circuit Breaker Compartilhado/Persistido
- Estado persistido na tabela `circuit_breakers` do SQLite (`CLOSED`, `OPEN`, `HALF_OPEN`) para que todos os workers/instâncias que compartilham o banco respeitem a abertura do circuito (evitando o anti-pattern de circuit breaker isolado apenas em memória de processo).
- Abre após `N` falhas consecutivas retentáveis (`5` por padrão), falha rápido durante o cooldown (`OPEN`) e executa sondas controladas em `HALF_OPEN` antes de fechar.

### 2.12 Retry com Exponential Backoff, Full Jitter, Deadline & Retry Budget
- Fórmula canônica Google SRE Cap. 22 (**Full Jitter**): `delay = random() * min(baseMs * 2^attempt, capMs)`.
- **Deadline propagation:** cada chamada verifica `Date.now() < deadlineMs` antes de aguardar backoff.
- **Retry budget:** limita amplificação de tentativas concorrentes em falhas sistêmicas.
- **Retry seletivo:** erros 4xx/negócio/assinatura inválida **não** sofrem retry; apenas 5xx, timeouts e indisponibilidade transitória.

### 2.13 Dead-Letter Queues (DLQ)
- Jobs que esgotam `max_attempts` ou sofrem erro definitivo são movidos atomicamente para `webhook_dlq` (`OPEN`), preservando `raw_payload`, `attempts`, `error_code` e `reason`.
- Suporta inspeção administrativa e `replay` seguro/idempotente após correção, registrando auditoria (`replayed_by`, `replayed_at`) e `REPLAYED`.

### 2.14 Secure Software Supply Chain
- `pnpm-lock.yaml` commitado e instalação no CI com `pnpm install --frozen-lockfile`.
- Node 24 LTS pinado (`engines` e CI), ESLint + TypeScript `strict: true`, Semgrep, CodeQL v4, Gitleaks (`fetch-depth: 0`), Trivy (`HIGH,CRITICAL`), `pnpm audit` e SBOM CycloneDX versionado/anexado como artefato.

---

## 3. Matriz de Rastreabilidade (Pesquisa → Implementação no `CORE_ZERO`)

| Tópico / Controle | Arquivo e Símbolo no `CORE_ZERO` |
|---|---|
| Máquina de estados (8 estados) | `src/payments/state-machine.ts` (`PaymentState`, `assertValidTransition`) |
| Interface `PaymentProvider` + 3 simuladores | `src/payments/provider.ts`, `src/payments/providers/*.ts` |
| Verificação HMAC raw-body + `timingSafeEqual` + replay window | `src/webhooks/signature.ts` (`verifyWebhookSignature`, `signWebhookPayload`) |
| Persist-before-process & idempotência de ingestão | `src/webhooks/processor.ts` (`WebhookProcessor.ingest`) |
| Worker assíncrono, cross-check, DLQ e replay | `src/webhooks/worker.ts` (`WebhookWorker`) |
| Circuit breaker persistido + full jitter + deadline + budget | `src/payments/resilience.ts` (`CircuitBreakerStore`, `executeWithResilience`) |
| Reconciliação three-way | `src/payments/reconciliation.ts` (`ReconciliationService.run`) |
| Ledger double-entry append-only & invariantes | `src/core/ledger.ts` (`LedgerService`, `verifyLedgerInvariants`) |
| Isolamento das rodadas experimentais | `src/core/rounds.ts` (`RoundsService`) |
| Risk Engine explicável (9 regras, fila, decisões, contestação, FPs) | `src/risk/rules.ts`, `src/risk/engine.ts` (`RiskEngine`) |
| Segregação e rotação de segredos (`kid`) | `src/security/secrets.ts` (`SecretsManager`) |
| Step-up HMAC admin | `src/security/stepup.ts` (`verifyAdminStepUp`) |
| Logs estruturados com redação automática | `src/security/logger.ts` (`StructuredLogger`, `redactSensitive`) |
| Backup online + manifesto assinado + restore verificado | `src/security/backup.ts` (`createSignedBackup`, `verifyAndRestoreBackup`) |
| Hardening HTTP (headers, CORS, rate limit, body limit, anti-pollution) | `src/app.ts` (`buildApp`), `src/security/sanitize.ts` |
| SAST customizado, Secrets, Trivy, CodeQL, k6 | `.semgrep/core-zero-rules.yml`, `.gitleaks.toml`, `.github/workflows/ci.yml`, `load/k6/core-zero-load.js` |

---

## 4. Extensão (Missão 06D — Terminal 4)

Aprofundamento de integração SSoT com o Financial Core, expiração de leases com *fencing token*, reconciliação distribuída e hardening operacional encontra-se em [Pesquisa Técnica 06D](./06d-payments-integration-hardening.md).
