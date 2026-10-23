# Relatório de Segurança — `CORE_ZERO` (Missão 04 + Auditoria Independente)

> **DECLARAÇÃO EXPLÍCITA DE NÃO-CERTIFICAÇÃO:**
> O `CORE_ZERO` **não** está certificado (PCI-DSS, SOC 2, ISO 27001 ou OWASP ASVS formal) e **não** está pronto para produção ou operação com dinheiro real. Todos os testes e varreduras ocorreram exclusivamente em ambiente local privado (`127.0.0.1`) com provedores simulados e créditos fictícios.

---

## 1. Controles Implementados vs. OWASP ASVS / Cheat Sheet Series

| Domínio ASVS | Controle Implementado no `CORE_ZERO` | Evidência em Código |
| --- | --- | --- |
| **V2 Autenticação** | Hashing `scryptSync` com salt 16 bytes + `timingSafeEqual`; dummy hash contra timing enumeration; lockout após 5 falhas (`423`); tokens de sessão armazenados em SHA-256 com pepper rotacionável; detecção de troca anormal de sessão e reuso de token revogado. | `src/core/auth.ts`, `apps/backoffice/src/lib/services/auth-service.ts` |
| **V4 Autorização** | RBAC (`player`, `analyst`, `admin`) + bloqueio de auto-atribuição de `admin` no registro público (`403`) + Step-Up HMAC-SHA256 (`X-Admin-StepUp`, TTL 60s) em todas as rotas administrativas e de risco; anti-BOLA em intents e contestações. | `src/routes/guards.ts`, `src/security/stepup.ts`, `apps/backoffice/src/lib/security/guard.ts` |
| **V5 Validação & Parser** | Schemas Zod `.strict()`, bloqueio de prototype pollution (`__proto__`, `constructor`, `prototype`), limite de body `64 KiB` (`413`), path traversal bloqueado em backup (`400`). | `src/app.ts`, `src/security/sanitize.ts`, `src/routes/admin.ts` |
| **V7 Logs & Segredos** | Wide structured events JSON por request/job com redação recursiva automática (`[REDACTED]`), segregação de segredos por escopo, rotação `ACTIVE -> GRACE -> REVOKED` por `kid`, apenas fingerprint SHA-256 persistida em DB. | `src/security/logger.ts`, `src/security/secrets.ts` |
| **V11 Lógica Financeira** | Máquina de 8 estados, double-entry append-only (triggers SQLite), confirmação pelo frontend explicitamente bloqueada (`403`), idempotência estrita cross-user/payload (`409`), reconciliação three-way e isolamento estrito entre `RiskEngine` e `RoundsService`. | `src/payments/state-machine.ts`, `src/core/ledger.ts`, `src/core/rounds.ts`, `src/payments/reconciliation.ts` |
| **V13 APIs & Webhooks** | Validação HMAC-SHA256 sobre `rawBody` antes do parsing JSON, janela de replay `±300s`, persist-before-process, CORS por allowlist explícita, Helmet + `Cache-Control: no-store`, rate limiting segregado e bind padrão restrito a `127.0.0.1`. | `src/webhooks/signature.ts`, `src/webhooks/processor.ts`, `src/app.ts`, `src/security/config.ts` |

---

## 2. Resultados Reais das Ferramentas de Segurança

### 2.1 Semgrep SAST (`uvx semgrep scan`)
- **Rulesets:** `.semgrep/core-zero-rules.yml`, `p/security-audit`, `p/owasp-top-ten`, `p/typescript`, `p/golang` (348 regras em 172 arquivos).
- **Erros de parser/config:** `0` (`reports/semgrep-audit.json`).
- **Achados em `src/`, `internal/`, `cmd/`, `sim/`, `scripts/`:** **`0`** (após correção de `AUD-018` em `src/security/backup.ts:107` e `src/db/client.ts:48-55`).
- **Achados remanescentes:** `15` ocorrências de `core-zero-forbid-sql-template-interpolation` em `apps/backoffice/src/app/api/v1/admin/approvals/route.ts:12` e `apps/backoffice/src/lib/services/admin-service.ts` (`whereSql` e `USER_SORT_ALLOWLIST`). Revisão manual confirmou parametrização via `?` e allowlist estática (registrado como limitação P4 para refatoração futura).

### 2.2 Gitleaks (`gitleaks detect --no-git`)
- **Resultado final:** **`0` leaks encontrados** sobre `1.41 MB` varridos (`reports/gitleaks-report.json`), após correção de dummy salt literal hex em `src/core/auth.ts` e exclusão de artefatos de build (`.next/`, `dist/`) em `.gitleaks.toml`.

### 2.3 Trivy (`trivy fs`) & `pnpm audit`
- **Vulnerabilidades (`pnpm audit --audit-level=high`):** **`0`** (`info: 0, low: 0, moderate: 0, high: 0, critical: 0`) após upgrade de `zod` `3.25.76` -> `4.6.7` (`AUD-017`, `reports/pnpm-audit.json`).
- **Trivy (`vuln,secret,misconfig`):** **`0` vulnerabilidades**, **`0` secrets**, **`1` misconfiguration `LOW`** (`Dockerfile` `DS-0026`: sem instrução `HEALTHCHECK`) (`reports/trivy-report.json`).
- **SBOM CycloneDX:** Gerado em `sbom/bom.cdx.json` (CycloneDX 1.7, `186` componentes).

### 2.4 CodeQL
- Configurado em `.github/workflows/ci.yml` (`github/codeql-action/init@v4`, `autobuild@v4`, `analyze@v4` com `queries: security-and-quality`).
- **Limitação local:** A CLI `codeql` não está instalada nesta estação de trabalho, portanto a execução semântica completa ocorre somente no runner GitHub Actions.

### 2.5 Suítes de Segurança Automatizadas
- `tests/security/authz-gate.test.ts` + `tests/security/hardening.test.ts` + `tests/security/audit-regressions.test.ts`: **100% aprovados** dentro da suíte de 12 arquivos / 21 testes (`pnpm test`).
- Auditoria detalhada dos 18 defeitos corrigidos: [`docs/security/independent-pr-audit-report.md`](./independent-pr-audit-report.md).
