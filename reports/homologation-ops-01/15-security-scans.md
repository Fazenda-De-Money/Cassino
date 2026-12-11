# 15 — Scanners de Segurança (`Executados e Pendentes`)

## 1. Ferramentas Executadas

| Scanner / Versão | Escopo | Resultado |
|---|---|---|
| **`gitleaks` (`8.30.1`)** | Diff `45dca8e6..HEAD` | **`0` achados novos** (`rc=0`) |
| **`syft` (`1.57.2`)** | Repositório completo | SBOM CycloneDX gerado (`858` componentes em `sbom-syft.cdx.json`) |
| **`grype` (`0.122.1`)** | `sbom:sbom-syft.cdx.json` | **`0` vulnerabilidades** (`rc=0`) |
| **`trivy` (`0.77.0`)** | `trivy fs --scanners vuln,misconfig` | **`0` vulns / `0` misconfigs** (`rc=0`) |
| **`osv-scanner` (`2.7.1`)** | Lockfiles e módulos Go/JS | **`0` vulnerabilidades em pacotes** (`rc=0`) |
| **`govulncheck`** | Raiz e `services/financial-core` | **`0` OSVs afetando código** (`rc=0`) |
| **`pnpm audit --prod` / `npm audit --omit=dev`** | `apps/backoffice` e `apps/player` | **`0` vulnerabilidades** (`critical/high/moderate/low = 0`) |
| **`gosec`** | Raiz e `services/financial-core` | **`7` achados pré-existentes** (`rc=1`, idênticos em ambos scans): `2 HIGH` (`G101` em `services/financial-core/migrations/rotate.go:15-24` e `internal/auth/scopes.go:29`, falsos positivos de nomes de constantes/prefixos) e `5 MEDIUM` (`G204` subprocessos em `internal/testutil/env.go`) |

## 2. Ferramentas Não Executadas (`NOT_EXECUTED`)

| Ferramenta | Status | Motivo Exato |
|---|---|---|
| **OWASP ZAP (`zaproxy` / `zap.sh`)** | `NOT_EXECUTED` | Binário ausente no host; política proíbe instalação global/não revisada |
| **CodeQL (`codeql`)** | `NOT_EXECUTED` | Binário ausente no host |
| **pgTAP (`pg_prove`)** | `NOT_EXECUTED` | Binário ausente no host (cobertura PG validada via `go test -race` em `services/financial-core`) |
| **Squawk (`squawk`)** | `NOT_EXECUTED` | Binário ausente no host |
