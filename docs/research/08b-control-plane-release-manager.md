# Pesquisa Técnica 08B — Central Control Plane, QA Platform & Local Release Manager (`CORE_ZERO`)

## 1. Catálogo de Referências Open Source Estudadas

Todas as referências abaixo tiveram existência, licença e aplicabilidade técnica verificadas para operação estritamente local (`LOCAL_ONLY = TRUE`):

| Repositório | Licença | Foco Principal | Seleção no `CORE_ZERO` |
| --- | --- | --- | --- |
| `F1bonacc1/process-compose` | Apache-2.0 | Orquestração local de múltiplos processos, grafos de dependência, probes (`/health`, `/ready`) e shutdown gracioso | **Padrão adotado** (implementado nativamente em TypeScript/Node 24 sem binário extra) |
| `just-containers/s6-overlay` | MIT | Supervisão determinística `PID 1`, trees de dependência e captura estruturada de logs | **Referência** (conceitos de tree supervision + logs segregados) |
| `direnv/direnv` | MIT | Carregamento isolado de variáveis por diretório sem vazamento global entre worktrees | **Referência** (substituído por `env.template` + resolução por serviço) |
| `jdx/mise` | MIT | Toolchain versionada e execução hermética de CLIs (`node`, `pnpm`, `go`, `trivy`, `gitleaks`, `k6`) | **Já instalado e selecionado** (`mise.toml`) |
| `go-task/task` | MIT | Runner declarativo em YAML para tarefas idempotentes cross-stack | **Referência** (`package.json` scripts + CLI `cp`/`release`) |
| `getsops/sops` | MPL-2.0 | Cifra de manifestos/valores sensíveis em repouso com auditoria de chaves | **Referência** (manifesto mantido 100% sem segredos; `env.template` vazio) |
| `open-telemetry/opentelemetry-collector` | Apache-2.0 | Coleta e normalização vendor-neutral de spans, métricas e logs | **Referência** (wide events JSON em `LOG_FILE` + `/ready`) |
| `prometheus/prometheus` | Apache-2.0 | Scraping por pull, métricas temporais e regras de saúde | **Catalogado em `:9090`** como `NOT_CONFIGURED` localmente (probes reais via HTTP) |
| `grafana/grafana` | AGPL-3.0-only | Visualização de painéis SRE sobre fontes Prometheus/logs | **Referência** (ausente localmente; sem daemon supérfluo) |
| `Shopify/toxiproxy` | MIT | Proxy TCP para injeção determinística de latência, resets e falhas de rede | **Referência** (complementado por mock fault injector existente em TS) |
| `schemathesis/schemathesis` | MIT | Testes stateful e property-based baseados em OpenAPI 3.x | **Avaliado via `uvx`** (notas em `08b-contract-testing-notes.md`) |
| `microsoft/restler-fuzzer` | MIT | Fuzzing stateful de APIs REST respeitando dependências producer-consumer | **Referência** (proibido contra bancos ativos de outros agentes) |
| `grafana/k6` | AGPL-3.0-only | Carga progressiva com thresholds declarativos de `p95` e taxa de erro | **Já instalado e selecionado** (`k6` via `mise`) |
| `anchore/syft` | Apache-2.0 | Geração de SBOM CycloneDX/SPDX multi-ecossistema | **Avaliado junto ao Trivy** (`trivy fs --format cyclonedx` já ativo) |
| `anchore/grype` | Apache-2.0 | Varredura de vulnerabilidades sobre SBOMs CycloneDX/SPDX | **Avaliado junto ao Trivy** (`trivy fs` + `pnpm audit` ativos) |

---

## 2. Síntese dos Mecanismos Implementados no Terminal 4

1. **Process Supervision & Dependency Ordering:** Ordenação topológica de Kahn (`postgres -> redis -> financial-core -> game-engine -> payment-simulator -> backoffice`), recusa de inicialização para módulos ausentes (`NOT_CONFIGURED`), detecção prévia de porta ocupada e controle estrito de posse de PID (`.local-control-plane/owned-pids.json`, impedindo `kill` em processos externos ou dos Terminais 1/2/3).
2. **Health, Readiness & Graceful Shutdown:** Sondas tipadas (TCP/HTTP liveness/readiness), medição real de latência em `ms`, classificação inequívoca (`ONLINE | OFFLINE | DEGRADED | NOT_CONFIGURED | UNAVAILABLE`) e encerramento ordenado via `SIGTERM` seguido de grace timeout antes de `SIGKILL` somente em filhos próprios.
3. **Configuration Management & Least Privilege:** Manifesto versionado sem segredos (`services.manifest.json`), paths configuráveis via env, validação estrita anti-`0.0.0.0` e checagem de permissões (`mode & 0o077`) em arquivos locais de estado e log.
4. **Automated QA & Contract Testing:** Validador nativo zero-dependência sobre `openapi.yaml` (Financial Core) e `game-engine-openapi.yaml` (Game Engine), diferenciação obrigatória entre `isolated_mock`, `live_read_only` e `live_financial_core`, além de suíte efetiva sob `LIVE_FINANCIAL_CORE_TESTS=1` usando `owner_id` de teste isolado.
5. **Local Release Manager & Supply Chain:** Auditoria Git somente-leitura multi-repositório (`77f32f7` no Financial Core vs `b41235f` no monorepo `core-zero`), detecção de commits únicos/compartilhados/equivalentes (`patch-id`), limites de 500 linhas, integridade de `.bundle`, histórico de segredos via `gitleaks --redact` sem impressão de valores e SBOM consolidado.
