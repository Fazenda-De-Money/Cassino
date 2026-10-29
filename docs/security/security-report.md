# Relatório de Segurança — `CORE_ZERO` (Missão 04 + 06D Terminal 4)

> **DECLARAÇÃO EXPLÍCITA DE NÃO-CERTIFICAÇÃO:**
> O `CORE_ZERO` **não** está certificado (PCI-DSS, SOC 2, ISO 27001 ou OWASP ASVS formal) e **não** está pronto para produção ou operação com dinheiro real. Todos os testes e varreduras ocorreram exclusivamente em ambiente local privado (`127.0.0.1`) com provedores simulados e créditos fictícios.

---

## 1. Controles Implementados vs. OWASP ASVS / Cheat Sheet Series

| Domínio ASVS | Controle Implementado no `CORE_ZERO` | Evidência em Código |
| --- | --- | --- |
| **V2 Autenticação** | Hashing `scryptSync` com salt 16 bytes + `timingSafeEqual`; dummy hash contra timing enumeration; lockout após 5 falhas (`423`); tokens de sessão armazenados em SHA-256 com pepper rotacionável; detecção de troca anormal de sessão e reuso de token revogado. | `src/core/auth.ts`, `docs/security/pam-mfa-contracts.md` |
| **V4 Autorização** | RBAC (`player`, `analyst`, `admin`) + bloqueio de auto-atribuição de `admin` no registro público (`403`) + Step-Up HMAC-SHA256 (`X-Admin-StepUp`, TTL 60s) em todas as rotas administrativas e de risco; anti-BOLA em intents e contestações; JWT `HS256` (`iss`/`aud`) em chamadas S2S ao Financial Core. | `src/routes/guards.ts`, `src/security/stepup.ts`, `src/payments/financial-core/adapter.ts` |
| **V5 Validação & Parser** | Schemas Zod `.strict()`, bloqueio de prototype pollution (`__proto__`, `constructor`, `prototype`), limite de body `64 KiB` (`413`), path traversal e symlink/overwrite de banco ativo bloqueados em backup/restore (`400`), manifesto validado via Zod. | `src/app.ts`, `src/security/sanitize.ts`, `src/security/backup.ts`, `src/routes/admin.ts` |
| **V7 Logs & Segredos** | Wide structured events JSON por request/job (`LOG_FILE` + redação recursiva `[REDACTED]`), segregação de segredos por escopo, rotação `ACTIVE -> GRACE -> REVOKED` por `kid`, apenas fingerprint SHA-256 persistida em DB, comparação constante via `timingSafeEqual`. | `src/security/logger.ts`, `src/security/secrets.ts`, `src/payments/service.ts` |
| **V11 Lógica Financeira** | Máquina de 8 estados, double-entry append-only (`financial_core` SSoT em `127.0.0.1:8080` ou `local_unit_only` offline), `confirm` bloqueado pelo frontend (`403`), idempotência estrita cross-user/payload (`409`), reconciliação cross-service e isolamento estrito entre `RiskEngine` e `RoundsService`. | `src/payments/state-machine.ts`, `src/payments/financial-settlement.ts`, `src/core/ledger.ts`, `src/payments/reconciliation-cross.ts` |
| **V13 APIs & Webhooks** | Validação HMAC-SHA256 sobre `rawBody` antes do parsing JSON, janela de replay `±300s`, persist-before-process com lease + fencing token (`fencing_token`), CORS por allowlist explícita, Helmet + `Cache-Control: no-store`, rate limiting segregado e bind padrão restrito a `127.0.0.1:8082`. | `src/webhooks/signature.ts`, `src/webhooks/processor.ts`, `src/webhooks/lease.ts`, `src/app.ts`, `src/security/config.ts` |

---

## 2. Resultados Reais das Ferramentas de Segurança (Missão 06D)

### 2.1 Semgrep SAST (`uvx semgrep scan`)
- **Rulesets:** `.semgrep/core-zero-rules.yml`, `p/typescript`, `p/security-audit` (`95` regras ativas sobre `73` arquivos rastreados em `src/`, `tests/`, `scripts/`, `tools/`, `infra/`).
- **Erros de parser/config:** `0` (`reports/semgrep-audit.json`).
- **Achados em Terminal 4 (`src/`, `tests/`, `scripts/`, `tools/`, `infra/`):** **`0`**.
- **Handoff Terminal 3 (`apps/backoffice/`):** Snapshot inicial dos `15` achados de `core-zero-forbid-sql-template-interpolation` inventariado em [`docs/security/terminal-03-sql-handoff.md`](./terminal-03-sql-handoff.md) (sem edições do T4 em `apps/backoffice/`).

### 2.2 Gitleaks (`gitleaks detect --no-git` e auditoria histórica 08B)
- **Working tree T4 (`gitleaks --no-git`):** **`0` leaks encontrados** sobre `1.71 MB` varridos (`reports/gitleaks-report.json`).
- **Regressão histórica Git (`T1..T4`):** Ver [`docs/security/secret-history-audit-08b.md`](./secret-history-audit-08b.md) (`BLOCKED_HISTORICAL_SECRET` sem impressão de segredos).

### 2.3 Trivy (`trivy fs` / `trivy config`), SBOM Consolidado & `pnpm audit`
- **Vulnerabilidades (`pnpm audit --json`):** **`0`** (`info: 0, low: 0, moderate: 0, high: 0, critical: 0` em `reports/pnpm-audit.json`).
- **Trivy (`vuln,secret,misconfig`):** **`0` vulnerabilidades**, **`0` secrets**, **`0` misconfigurations** (`reports/trivy-report.json`), incluindo `infra/Dockerfile.payments`.
- **SBOM CycloneDX consolidado (08B):** `263` componentes nas 4 worktrees (`T1=77`, `T2=16`, `T3=113`, `T4=57` em `sbom/bom.cdx.json`) — ver [`docs/supply-chain/consolidated-sbom-report-08b.md`](../supply-chain/consolidated-sbom-report-08b.md).

### 2.4 CodeQL, Docker CLI, Syft & Grype
- **CodeQL / Docker / Syft standalone:** CLIs `codeql` e `docker` ausentes localmente; `syft` standalone indisponível na janela offline e download da base do `grype@0.122.1` expirou (`RC=124`).

### 2.5 Suítes Automatizadas e Gates (Missão 08B)
- `pnpm run typecheck && pnpm run lint && pnpm run build`: aprovados (`0` erros).
- `pnpm test`: **`27` arquivos (`59` testes) aprovados + `1` suíte live opcional ignorada (`tests/system/live-financial-core.test.ts`, executada com `1/1` aprovado quando `LIVE_FINANCIAL_CORE_TESTS=1`)**.
- `pnpm run verify:invariants`, `verify:reconciliation`, `verify:authz`, `verify:backup`: todos aprovados.
- Auditoria anterior preservada: [`docs/security/independent-pr-audit-report.md`](./independent-pr-audit-report.md).

---

## 3. Evolução de Segurança, QA & Observabilidade (Missão 09D — Terminal 4)

- **Prevenção local (`secret-guard` + `.pre-commit-config.yaml`):** `pnpm run security:guard` varreu **`208` arquivos rastreados com `0` violações**; hook local bloqueia inserção de segredos ou extensões de binários indevidos sem tocar no histórico.
- **Auditoria histórica em 5 estados (`secret-classifier.ts` + `secret-auditor.ts`):** Working tree `T4` validada limpa (`workingTreeClean = true`, `Gitleaks --no-git = 0` em `2.26 MB`), `T1/T2/T3` classificados em `BLOCKED_HISTORICAL_SECRET` e `T4` em `REVIEW_REQUIRED` (apenas `3` falsos positivos históricos já substituídos antes do `HEAD`). Ver [`docs/security/historical-secret-audit-09d.md`](./historical-secret-audit-09d.md) e [`docs/security/secret-remediation-plan-09d.md`](./secret-remediation-plan-09d.md).
- **Scanners T4 atualizados (`09D`):** `uvx semgrep scan` (`0` achados, `0` erros), `Trivy fs --scanners vuln,secret,misconfig` (`0` vulns, `0` secrets, `0` misconfigs) e `pnpm audit --json` (`0` vulnerabilidades).
- **Standard Webhooks v1 dual mode (`src/webhooks/standard-webhooks.ts`):** Assinatura e verificação interoperáveis (`webhook-id`, `webhook-timestamp`, `webhook-signature` `v1,...`, chaves `whsec_`, janela `±300s`, rotação com múltiplas chaves e `timingSafeEqual`) cobertas em `tests/integration/standard-webhooks.test.ts` (`2/2` aprovados).
- **Chaos QA real com Toxiproxy (`tests/chaos/toxiproxy-harness.ts`):** Teste de latência, timeout, reset de conexão e recuperação contra binário real `toxiproxy-server` em loopback (`tests/chaos/advanced-chaos.test.ts`, `1/1` aprovado).
- **Observabilidade & Painel Somente Leitura:** Endpoint OpenMetrics `/metrics` (`127.0.0.1:8095`) com proteção contra vazamento de valores financeiros/segredos e dashboard HTML estático/loopback sem botões ou formulários de publicação remota.
- **Limitações honestas preservadas no host:** CLIs `codeql`, `docker`, `prometheus`, `otel-collector` e `syft` standalone ausentes localmente; `grype@0.122.1` sofreu timeout offline (`RC=124`).
