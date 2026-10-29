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
- **Rulesets:** `.semgrep/core-zero-rules.yml`, `p/typescript`, `p/security-audit` (`94` regras ativas sobre `52` arquivos rastreados em `src/`, `tests/`, `scripts/`, `infra/`).
- **Erros de parser/config:** `0` (`reports/semgrep-audit.json`).
- **Achados em Terminal 4 (`src/`, `tests/`, `scripts/`, `infra/`):** **`0`**.
- **Handoff Terminal 3 (`apps/backoffice/`):** Os `15` achados de `core-zero-forbid-sql-template-interpolation` em `apps/backoffice/` permanecem isolados fora do escopo do Terminal 4 e catalogados com evidência de linha e remediação sugerida em [`docs/security/terminal-03-sql-handoff.md`](./terminal-03-sql-handoff.md).

### 2.2 Gitleaks (`gitleaks detect --no-git`)
- **Resultado final:** **`0` leaks encontrados** sobre `484.15 KB` varridos (`reports/gitleaks-report.json`).

### 2.3 Trivy (`trivy fs` / `trivy config`) & `pnpm audit`
- **Vulnerabilidades (`pnpm audit --json`):** **`0`** (`info: 0, low: 0, moderate: 0, high: 0, critical: 0` em `reports/pnpm-audit.json`).
- **Trivy (`vuln,secret,misconfig`):** **`0` vulnerabilidades**, **`0` secrets**, **`0` misconfigurations** (`reports/trivy-report.json`), incluindo validação estática de `infra/Dockerfile.payments` (`USER node`, `HOST=127.0.0.1`, `PORT=8082`, `HEALTHCHECK`).
- **SBOM CycloneDX:** Gerado em `sbom/bom.cdx.json` (CycloneDX 1.7, `57` componentes de produção).

### 2.4 CodeQL e Docker CLI
- **CodeQL:** Configurado em `.github/workflows/ci.yml` (`github/codeql-action/init@v4`, `autobuild@v4`, `analyze@v4`). A CLI `codeql` **não** está instalada localmente nesta estação de trabalho.
- **Docker CLI:** A CLI `docker` **não** está instalada localmente; `infra/Dockerfile.payments` foi validado estaticamente via `trivy config` (`0` misconfigs) e o runtime foi validado nativamente em `127.0.0.1:8082`.

### 2.5 Suítes Automatizadas e Gates
- `pnpm run typecheck && pnpm run lint && pnpm run build`: aprovados (`0` erros).
- `pnpm test`: **`21` arquivos / `44` testes aprovados** (incluindo `tests/security/{authz-gate,hardening,audit-regressions,risk-engine-hardening}.test.ts` e `tests/e2e/integrated-mission06d.test.ts`).
- `pnpm run verify:invariants`, `verify:reconciliation`, `verify:authz`, `verify:backup`: todos aprovados.
- Auditoria anterior preservada: [`docs/security/independent-pr-audit-report.md`](./independent-pr-audit-report.md).
