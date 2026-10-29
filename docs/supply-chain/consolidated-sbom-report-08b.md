# Auditoria Consolidada de Supply Chain & SBOM (`CORE_ZERO` — Missão 08B)

## 1. Inventário Consolidado de SBOM (`CycloneDX v1.7`)

Os SBOMs abaixo foram gerados localmente em modo somente-leitura via `trivy fs --format cyclonedx` sem envio de código a serviços externos (`sbom/bom.cdx.json` preservado para o Terminal 4):

| Terminal | Escopo / Manifesto Base | Ferramenta Utilizada | Componentes Catalogados | Vulnerabilidades Reportadas |
| --- | --- | --- | --- | --- |
| **T1** (`core-zero-financial-core`) | `go.mod` / Go toolchain | `trivy fs` (CycloneDX) | **`77`** | Depende de runner CI (`govulncheck` `0` no T1) |
| **T2** (`core-zero-t02-game-engine`) | `go.mod` | `trivy fs` (CycloneDX) | **`16`** | Depende de runner CI (`govulncheck` `0` no T2) |
| **T3** (`core-zero-t03-backoffice`) | `apps/backoffice/pnpm-lock.yaml` | `trivy fs` (CycloneDX) | **`113`** | Verificado no escopo local T3 |
| **T4** (`core-zero-t04-payments`) | `pnpm-lock.yaml` (`sbom/bom.cdx.json`) | `trivy fs` + `pnpm audit` | **`57`** | **`0`** (`info..critical`) |
| **Total Consolidado** | **4 worktrees (`T1..T4`)** | **CycloneDX v1.7** | **`263`** | **`0` no Terminal 4** |

---

## 2. Resultados Reais das Ferramentas de Auditoria Local (Terminal 4)

| Ferramenta | Escopo Executado | Resultado Observado | Observações / Limitações |
| --- | --- | --- | --- |
| **Semgrep** (`uvx semgrep`) | `src tests scripts tools infra` (`95` regras, `73` arquivos rastreados) | **`0` achados** (`0` erros de parser) | Rulesets `.semgrep/core-zero-rules.yml`, `p/typescript`, `p/security-audit` |
| **Gitleaks** (`--no-git`) | Working tree T4 (`1.71 MB` varridos) | **`0` leaks** | Exclui placeholders explicitamente prefixados por `sim_only_` em `.gitleaks.toml` |
| **Gitleaks** (`git`) | Histórico Git T1..T4 | Ver `secret-history-audit-08b.md` | Marca `BLOCKED_HISTORICAL_SECRET` sem expor valores |
| **Trivy** (`trivy fs`) | `vuln,secret,misconfig` no T4 | **`0` vulns, `0` secrets, `0` misconfigs** | DB em cache local |
| **`pnpm audit`** | `pnpm-lock.yaml` T4 | **`0` vulnerabilidades** | `info=0, low=0, moderate=0, high=0, critical=0` |
| **Grype** (`grype@0.122.1`) | `sbom:sbom/bom.cdx.json` | **`RC=124` (timeout 25s no download da base)** | Binário e Syft embutido (`v1.57.2`) presentes; DB remota indisponível em janela curta offline |
| **Syft** (standalone) | Check de disponibilidade `mise` | Indisponível dentro de janela offline (`timeout 10s`) | Coberto pelos CycloneDX gerados via `trivy fs` e pelo `Syft v1.57.2` dentro do pacote Grype |
| **CodeQL CLI** | Verificação local | **Ausente neste host** | Workflow GitHub Actions preservado inativo localmente (`.github/workflows/ci.yml`) |
