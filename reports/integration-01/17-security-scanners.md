# 17 — Scanners

| Ferramenta (versão) | Escopo | Resultado |
|---|---|---|
| gitleaks 8.30.1 (`--redact`, `.gitleaks.toml`) | ver 18 | só constantes de teste/fixtures |
| gosec (mise) | raiz + financial-core | 2 HIGH G101 falsos positivos (`rotate.go:15` = nomes de variáveis de ambiente; `scopes.go:29` = nome de escopo) + 5 MEDIUM G204 em `internal/testutil` (harness de teste) |
| govulncheck v1.10.0 / Go 1.26.11 | raiz + financial-core | 0 vulnerabilidades |
| npm audit | Player (prod e dev) | 0 |
| pnpm audit --prod | Backoffice (lockfile local de A) | 0 |
| trivy 0.77.0 fs (DB de 2026-12-09) | árvore rastreada `git archive HEAD` | 0 vuln / 0 secret / 0 misconfig (180 pacotes) |
| trivy config | 6 Dockerfiles | 27 checks cada, 0 falhas |
| grype 0.122.1 | árvore rastreada | 0 |
| SBOM | trivy CycloneDX | 183 componentes (`evidence/scans/sbom-cyclonedx.json`) |
| semgrep, osv-scanner, CodeQL, OWASP ZAP, syft | — | **indisponíveis**; não instalados (INT-NT-01) |

- Substituto parcial do DAST: smoke HTTP (12) e captura de headers (`evidence/security-headers.txt`).
