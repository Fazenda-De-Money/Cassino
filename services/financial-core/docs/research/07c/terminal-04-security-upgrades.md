# Plano de Upgrades — Terminal 4: Payments, Risk & Security (`CORE_ZERO` Missão 07C)

Plano destinado ao **Terminal 4 (Payments, Risk e Security)** com base na análise direta dos Grupos E e F (`svix-webhooks`, `openpay-platform`, `hyperswitch`, `toxiproxy`, `schemathesis`, `semgrep`, `codeql`, `k6`), respeitando estritamente licenças (`Payflow` e `async-payment-processor` apenas conceituais por ausência de `LICENSE`; zero provedores financeiros reais).

## 1. Oportunidades Identificadas
1. **Standard Webhooks Outbound + Rotação Zero-Downtime + Anti-SSRF (`P1`)**: construir entrega de webhooks sobre os `outbox_events` seguindo padrão aberto (`{id}.{ts}.{body}`, `v1,`, multi-chave `old_keys`, DNS filter anti-SSRF).
2. **Orquestração Simulada de Provedores com Retry Assimétrico (`P1/P2`)**: evitar cobrança/crédito duplicado em timeouts de provedores simulados (`SlowPsp`/`FlakyPsp`/`DummyConnector`) adotando `CircuitBreaker(TimeLimiter)` sem retry cego em `authorize` + `PaymentReconciler` compartilhando o mesmo CB.
3. **Callbacks Inbound Fail-Open Estruturado (`P1`)**: validar HMAC-SHA256 em tempo constante sobre `{ts}.{nonce}.{rawBody}`, fazer parse antes de consumir nonce no Redis (`SET NX` fail-open) e aplicar rate limit antes de fallback `checkStatus`.
4. **Proteção de Credenciais, PII e Expurgo de Payloads (`P1/P2`)**: wrappers tipados de PII impedindo vazamento em logs, API keys armazenadas via hash keyed (`BLAKE3`/SHA-256 + prefixo), AEAD para segredos de webhook e limpeza automática de payloads expirados.
5. **Esteira QA Local Sem Docker (`schemathesis` + `toxiproxy` + `semgrep` + `k6`) (`P0/P1`)**: automatizar chaos TCP local em Postgres/Redis, fuzzing stateful de contrato OpenAPI 3.1 e verificação SAST contínua.

## 2. Referências Específicas de Código
- **`svix/svix-webhooks` (`MIT`)**: `server/svix-server/src/worker.rs:54-246,486-723`, `core/message_app.rs:187-202`, `core/webhook_http_client.rs:158-231,680-799` (`NonLocalDnsResolver`), `core/cryptography.rs:59-112`, `v1/endpoints/endpoint/mod.rs:663-670` (`SENSITIVE_HEADERS`), `core/security.rs:213-331`, `expired_message_cleaner.rs`.
- **`Hurdadd/openpay-platform` (`MIT`)**: `ResilientPspClient.java:37-125` (`ADR-0004`), `CreatePaymentService.java:58-124`, `OutboxPublisher.java:33-99`, `PspCallbackController.java:44-95`, `HmacVerifier.java:21-71`, `RedisReplayGuard.java:30-66`, `PaymentReconciler.java:49-122`, `FailureInjectionE2eTest.java`.
- **`juspay/hyperswitch` (`Apache-2.0` + `NOTICE`)**: `crates/hyperswitch_interfaces/src/{api.rs,webhooks.rs}`, `dummyconnector.rs`, `common_utils/src/{pii.rs,outbound_url.rs}`, `core/api_keys.rs:49-135`, `unverified_rate_limit.rs`.
- **`Shopify/toxiproxy` (`MIT`) & `schemathesis/schemathesis` (`MIT`)**: `toxics/{latency,reset_peer,packet_loss}.go`, `src/schemathesis/specs/openapi/adapter/v3_1.py` + resultados das PoCs 2 e 3.
- **Conceitual apenas (`NO_LICENSE`)**: `async-payment-processor` (conceito IP pinning preservando `Host` e `sni_hostname`).

## 3. Soluções Propostas
1. Adotar o pacote demonstrado na PoC 3 (`Standard Webhooks`: `v1,<base64>` HMAC-SHA256 sobre `id.ts.payload`, janela ±5min, rotação com conjunto `[primary, old_keys...]`), cifrando segredos em repouso com AEAD (`AES-256-GCM` / `XChaCha20Poly1305`) e usando custom `net.Dialer.Control` bloqueando IPs não públicos (`loopback`, RFC1918, `169.254.0.0/16`, multicast) e `CheckRedirect` desabilitado.
2. Definir interface `SimulatedProviderPort` com implementações locais (`SlowProvider`, `FlakyProvider`, `DeterministicProvider`): operações mutáveis (`Authorize`/`Payout`) usam `CircuitBreaker + Timeout` **sem retry automático** (timeout grava `PENDING_PROVIDER`), enquanto `CheckStatus` usa `Retry(CircuitBreaker)` ignorando `4xx` definitivos; reconciliador temporal (`2m..24h`) resolve estados pendentes.
3. No receptor de callbacks simulados: parsear/validar JSON -> verificar assinatura HMAC constante + janela ±5min -> registrar nonce no Redis (`SET NX`, modo fail-open com fallback em constraint única do DB se Redis cair) -> atualizar estado via máquina transacional idempotente antes de chamar `CORE_ZERO`.
4. Introduzir tipos Go `SecretString`/`RedactedEmail` implementando `slog.LogValuer` e `fmt.Stringer` (`"[REDACTED]"`), hash SHA-256/BLAKE3 + prefixo visível para tokens/chaves de parceiro, e TTL de retenção/expurgo para corpo de eventos antigos.
5. Integrar scripts de verificação local sem Docker: `toxiproxy-server` (PoC 2) contra Redis/Postgres efêmeros + `uvx schemathesis` contra specs OpenAPI + `uvx semgrep` (`--error`).

## 4. Ordem de Implementação
1. Implementar **Standard Webhooks** signer/verifier + rotação `old_keys` + `net.Dialer.Control` anti-SSRF + worker consumidor sobre os eventos do `CORE_ZERO` (após Claim-Publish-Mark no T1).
2. Implementar `SimulatedProviderPort` (`SlowProvider`, `FlakyProvider`), `ResilientProviderClient` e `ProviderReconciler`.
3. Implementar receptor de callback simulado com replay guard + idempotência `body_hash`.
4. Adicionar wrappers `slog.LogValuer` anti-vazamento de PII/segredos e retenção automática de payloads.
5. Integrar suíte `toxiproxy` + `schemathesis` + `semgrep` nos scripts locais de QA.

## 5. Dependências
- Refatoração do `OutboxRelay` no Terminal 1 (`Claim-Publish-Mark` com `claimed_at`) para evitar bloqueio de pool em entregas lentas.
- Contrato OpenAPI 3.1 corrigido (`ST101`/`ST103`) no Terminal 1 para execução limpa do `schemathesis`.

## 6. Testes Necessários
- **PoC 3 estendida (`-race`)**: assinatura com múltiplas chaves em rotação, rejeição >5m e payload adulterado, concorrência de inbox `RecordOnce`.
- **Anti-SSRF**: tentativa de webhook apontando para `127.0.0.1`, `10.0.0.1`, `169.254.169.254`, redirect 302 para IP privado -> bloqueio 100%.
- **Chaos (`toxiproxy`)**: injeção de `reset_peer`, `latency 2s` e corte no Redis/provedor simulado validando transição para `PENDING_PROVIDER` e posterior reconciliação `discrepancy_count == 0`.

## 7. Metas Mensuráveis
- **0** callbacks ou webhooks aceitos fora da janela ±5min ou com assinatura inválida (`subtle.ConstantTimeCompare`).
- **0** requisições SSRF bem-sucedidas para faixas privadas/link-local.
- **0** operações duplicadas sob falha de rede (`latency`/`reset_peer` + `SIGKILL` simulado).
- **`< 10 µs/op`** de overhead criptográfico por assinatura/verificação de webhook (`7.6 µs` Sign / `9.3 µs` Verify medidos na PoC 3).

## 8. Sugestão de Fatiamento em Futuras PRs
- `PR-T04-NEXT-01`: Pacote Standard Webhooks (HMAC-SHA256, `old_keys`, Anti-SSRF DNS/Dialer Control, AEAD secrets).
- `PR-T04-NEXT-02`: Worker outbound com `Retry-After`, jitter ±20% e auto-disable circuit breaker de endpoint.
- `PR-T04-NEXT-03`: `SimulatedProviderPort` (`Slow`/`Flaky`) + `ResilientProviderClient` + `ProviderReconciler` + callback inbound.
- `PR-T04-NEXT-04`: `slog.LogValuer` PII wrappers, hash de API keys e automação QA sem Docker (`toxiproxy` + `schemathesis`).
