# 15 — Supply Chain, Lockfiles, SBOM, Scanners e Containers

Auditoria completa sobre `CODE_HEAD = 0faae93a0067561f81c681709b4a1f285236269b` sem instalações globais nem `sudo` (ferramentas executadas isoladamente via `mise x` e cache local offline).

## 1. Lockfile e Build Hermético do Backoffice (`a603d05f`, `368a5d14`)
- `apps/backoffice/pnpm-lock.yaml` (589 pacotes, `sha256: 507307b934ea2046d96001bc5036629ae7a4428b39bb31d5b59b03828aae2449`) agora está rastreado no Git após remoção da exclusão em `.gitignore` raiz e `apps/backoffice/.gitignore`.
- `apps/backoffice/Dockerfile` atualizado para usar `pnpm@10.34.5` com `--frozen-lockfile --config.node-linker=hoisted`, garantindo build reproduzível e visibilidade integral pelos scanners de árvore rastreada.

## 2. Ferramentas Executadas (Versões e Resultados Reais)

| Ferramenta | Versão | Escopo | Resultado Real |
| --- | --- | --- | --- |
| `osv-scanner` | `2.7.1` | 4 manifests (`go.mod`, `services/financial-core/go.mod`, `apps/player/package-lock.json`, `apps/backoffice/pnpm-lock.yaml` = **1.285 pacotes**) | **0 vulnerabilidades** (`No issues found`) |
| `syft` | `1.57.2` | Diretório completo -> `reports/security-02/sbom-syft.cdx.json` (CycloneDX compactado 1 linha, 0 paths `/home/`) | **799 componentes** catalogados |
| `grype` | `0.122.1` | SBOM Syft (`--only-fixed`) | **0 vulnerabilidades** (`0 matches`) |
| `trivy config` | `0.77.0` | 6 Dockerfiles (`apps/*`, `deploy/cais/*`, `infra/*`, `services/financial-core/*`) | **0 misconfigs HIGH/CRITICAL** |
| `trivy fs` | `0.77.0` | Manifests Go/npm/pnpm + configs | **0 vulnerabilidades / 0 misconfigs HIGH/CRITICAL** |
| `semgrep` *(offline)* | `1.188.0` | 43 regras customizadas locais em `2.162` arquivos rastreados (`0faae93a`) | **24 achados** (0 crash leak, 0 pgsoft rigging; classificados abaixo) |
| `govulncheck` | Go `v1.1.4+` / stdlib | Módulo raiz Go + `services/financial-core` | **0 vulnerabilidades** |
| `gosec` | dev (`securego/gosec`) | Raiz (50 arquivos) + Financial Core (46 arquivos) | Raiz: **0**; FC: **7** FPs documentados (`G101` em `rotate.go:15-24` e `scopes.go:29`; `G204` em `internal/testutil/env.go`) |
| `pnpm audit` / `npm audit` | Backoffice / Player | `--audit-level=high` | **0 vulnerabilidades** em ambos |

### Detalhamento dos 24 Achados do Semgrep Offline (`0faae93a`)
- `6` correspondem às próprias declarações das regras em `.semgrep-*.yml`.
- `7` correspondem a referências autorizadas do `pixi.js` em canvases de jogos próprios (`Imperium/Guardian/Jade/Obsidian/AnimationLab`).
- `6` são falsos positivos / UI non-cryptographic comparisons em `apps/player/src/lib/aviador/use-aviador-game.ts:312` e `consumer-lab/src/{semantic,studio}.ts`.
- `1` alerta em script offline de laboratório (`labs/game-gallery/scripts/math_sdk_runner.py:58`, `stdlib random`).
- `4` alertas em ferramentas exclusivas de dev/diagnóstico (`labs/t05-external-game-lab/verify-lab.mjs:38` e `tools/local-control-plane/validation/doctor.ts:45`).

## 3. Containers e Pinagem por Digest (`@sha256`)
- **Já pinados:** `apps/player/Dockerfile` (`node:24-slim@sha256:f3690d9d...7b48f`) e `apps/backoffice/Dockerfile` (`node:24-slim@sha256:f3690d9d...7b48f`).
- **Pendência para backlog pós-integração (sem digest `@sha256`):**
  - `services/financial-core/Dockerfile`: `golang:1.26-alpine`, `alpine:3.21`
  - `deploy/cais/Dockerfile.game-engine` e `Dockerfile.sim-report`: `golang:1.26-alpine`, `alpine:3.21`
  - `infra/Dockerfile.payments`: `node:24-alpine`
  - `deploy/cais/compose.staging.yml`: `postgres:17-alpine`, `redis:7-alpine`, `${T3_BACKOFFICE_IMAGE}`, `${T3_PLAYER_IMAGE}`
- **Quarentena preservada:** `services/pgsoft-h5` removido; nenhum bundle externo de terceiros sem proveniência/licença validada foi executado (`arcade` permanece isolado no `INT-MED-05` do Terminal B).

## 4. Ferramentas Explicitamente Indisponíveis no Ambiente
Não foram instaladas nem forçadas sem fonte autorizada: **CodeQL**, **OWASP ZAP (`zaproxy`)**, **`pg_prove` (pgTAP CLI)**, **`squawk`** e rulesets online do Semgrep (`p/owasp-top-ten`). Todas estão registradas como `NOT_EXECUTED` com transparência total.
