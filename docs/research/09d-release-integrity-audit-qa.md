# Pesquisa Técnica 09D — Release Integrity, Historical Secret Audit, Standard Webhooks & Chaos QA

## 1. Síntese das Fontes Locais (`core-zero-research`)

1. **`terminal-04-security-upgrades.md`:** Define adoção de Standard Webhooks v1 (`{id}.{ts}.{body}`, `v1,<base64>`, rotação multi-chave `[active, grace...]`, `ConstantTimeCompare`), callbacks inbound com proteção anti-replay (`±5 min`), encapsulamento de PII/segredos em log e esteira local QA sem Docker (`toxiproxy` + `schemathesis` + `semgrep`).
2. **`poc-qa-chaos-and-webhooks.md`:**
   - **PoC 2A (`Shopify/toxiproxy`):** compilado localmente em `core-zero-research/experiments/chaos-contract-qa/bin/toxiproxy-server`; validou latência, falha e recuperação no Postgres/Redis sem Docker (`1.4 ms` recovery).
   - **PoC 2B (`schemathesis` v4.34.4):** executou `916` casos OpenAPI 3.1 em `4.87s` descobrindo divergências de contrato (`ST101` HTTP `500` UTF-8 surrogate + `10` casos `ST103` códigos HTTP não documentados no T1).
   - **PoC 3 (`Standard Webhooks`):** `Sign` (`7613 ns/op`), `Verify` (`9256 ns/op`), multi-chave em rotação e deduplicação concorrente (`32` goroutines -> `1` aceito, `31` deduplicados).
3. **`licenses/license-provenance-audit.md`:** Regra estrita de clean-room sobre códigos `AGPL-3.0`, `LGPL` ou `NO_LICENSE`; apenas `MIT` e `Apache-2.0` são compatíveis com eventual incorporação mantendo atribuição/NOTICE.

---

## 2. Catálogo de Ferramentas Open Source Verificadas (Seção 5)

| Projeto | Licença Verificada | Papel e Decisão no Terminal 4 (`LOCAL_ONLY`) |
| --- | --- | --- |
| `gitleaks/gitleaks` | **MIT** | Scanner principal de working tree e histórico Git (`--redact`, ativo via `mise`). |
| `trufflesecurity/trufflehog` | **AGPL-3.0** | Referência conceitual de classificação (`active` vs `synthetic/fixture` sem enviar segredos externamente). |
| `newren/git-filter-repo` | **MIT OR GPL-2.0-or-later** | Estudo de estratégia de saneamento; **proibido** executar nos repositórios reais (`HISTORY_REWRITES = 0`). Testado apenas em demonstração descartável em `/tmp`. |
| `pre-commit/pre-commit` | **MIT** | Configuração local opcional em `.pre-commit-config.yaml` complementada por `pnpm run security:guard`. |
| `getsops/sops` | **MPL-2.0** | Referência para proteção de artefatos; no `CORE_ZERO` nenhum segredo real é versionado. |
| `svix/svix-webhooks` | **MIT** | Referência arquitetural para rotação multi-chave `v1,<base64>` e entrega resiliente. |
| `standard-webhooks/standard-webhooks` | **MIT** | Implementado em clean-room em `src/webhooks/standard-webhooks.ts` (`webhook-id`, `webhook-timestamp`, `webhook-signature`). |
| `Shopify/toxiproxy` | **MIT** | Binário local existente acionado via API HTTP loopback em `tests/chaos/` com fallback Node TCP. |
| `schemathesis/schemathesis` | **MIT** | Uso documentado exclusivamente sobre mocks/bancos efêmeros isolados (nunca sobre dados de outros terminais). |
| `prometheus/prometheus` | **Apache-2.0** | Formato OpenMetrics `0.0.4` emitido por `tools/local-control-plane/monitoring/observability.ts` + template `127.0.0.1:9090`. |
| `open-telemetry/opentelemetry-collector` | **Apache-2.0** | Modelo semântico para métricas JSON OTel e wide structured logs; collector daemon opcional ausente localmente. |
