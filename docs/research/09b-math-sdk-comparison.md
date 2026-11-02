# Pesquisa Comparativa — Mathematical SDK, Simulation Studio e Isolamento (Missões 09B + 09B.1)

**Política de origem e licenciamento:** Nenhum repositório externo foi re-clonado nesta etapa; toda análise utilizou os clones já auditados em `core-zero-research/upstream/` (`license-provenance-audit.md`) e metadados públicos verificados via `git ls-remote`, aplicando **reimplementação clean-room** em Go e Python sem cópia literal de código de terceiros e sem introdução de dependências não justificadas.

## 1. Síntese das Fontes Internas Incorporadas

- `core-zero-research/reports/terminal-02-engine-upgrades.md`: mapeou upgrades prioritários para o Terminal 2 — `BlindMath` + `assertPure` + `mathContentHash` (`open-rgs`), `CryptoRng` fail-closed + `sanitize_game_intent`, saga Two-Phase + versionamento estilo Temporal `GetVersion`, `PlayerView` + `STRIP_SECRETS` (`boardgame.io`), e métricas `CVaR`/`ETL` + manifesto SHA-256 (`math-sdk`).
- `core-zero-research/reports/competitive-architecture-matrix.md`: consolidou matriz comparativa entre `open-rgs`, `math-sdk`, `temporalio/sdk-go`, `boardgame.io`, `nakama` e `vfair-games`.
- `core-zero-research/reports/core-zero-next-generation-roadmap.md`: definiu separação estrita entre matemática (`BlindMath`, Terminal 2), renderização gráfica (`Game Rendering SDK`, Terminal 3) e simulação estatística (`Simulation Studio`, Terminal 2).
- `core-zero-research/licenses/license-provenance-audit.md`: inventário de licenças compatíveis (MIT, Apache-2.0, BSD-2/3-Clause, LGPL-2.1/MPL-2.0 para tooling).

## 2. Inventário de Repositórios Avaliados (Existência, Licença, SHA e Decisão)

| Projeto / URL | SHA Analisado | Licença | Arquivos / Evidências Estudadas | Decisão no CORE_ZERO (T2) |
| --- | --- | --- | --- | --- |
| `open-rgs/open-rgs` | `7e932ffd35ec` | MIT | `packages/core/src/ts-math.ts`, `rng.ts`, `wire-validate.ts` | **Adotado (clean-room):** `BlindMath`, purity gate estático (`assertPure`), `CryptoRng` fail-closed, validação shallow de borda (`wire-validate`). |
| `engineio/math-sdk` | `141b4e89065a` | MIT | `utils/rgs_verification.py`, `src/config/distributions.py` | **Adotado (clean-room):** métricas de cauda (`CVaR`, `ETL`), quantis, `excess_kurtosis`/`skew`, manifesto SHA-256 `verification.json`. |
| `vfairgames/vfair-games` | `ccdb1b2f8bbf` | Apache-2.0 | Arquitetura monorepo (`prisma/docs/wallet-reconciliation.md`) | **Referência arquitetural:** separação de verificação independente e reconciliação de carteira. |
| `boardgameio/boardgame.io` | `47adef2b46e3` | MIT | `src/core/player-view.ts` (`PlayerView.STRIP_SECRETS`) | **Adotado e endurecido (clean-room):** DTOs por allowlist explícita (`internal/view`) ao invés de apenas `delete` em cópia rasa. |
| `temporalio/sdk-go` | `0f88bdffaa00` | MIT | `workflow/workflow.go` (`GetVersion`, replay determinístico) | **Adotado como padrão (sem dependência):** resolução estrita de versão no `RoundRecord`/`Registry` sem reinterpretar histórico no recovery WAL. |
| `heroiclabs/nakama` | `0425901138d6` | Apache-2.0 | `server/session_registry.go` (`LocalSessionRegistry`, `Disconnect`) | **Referência:** manteve `auth.SessionRegistry` em memória com revogação explícita sem criar IdP concorrente ao PAM. |
| `andreivorobiev/virtual-casino-simulator` | `7c2337706c5f` | Apache-2.0 | `codex/prompts/module_{slots,roulette,ledger}.md` | **Referência de domínio:** organização modular de jogos experimentais e ledger. |
| `numpy/numpy` | `f631241ed651` | BSD-3-Clause | Vetorização `PCG64`, `SeedSequence`, `bincount` (`2.5.5` local) | **Em uso (`sim/`):** núcleo vetorizado para 100k/1M/10M rodadas em chunks limitados. |
| `scipy/scipy` | `a93ee3955abc` | BSD-3-Clause | `scipy.stats.chisquare`, `norm.ppf`, `binomtest` (`1.18.1` local) | **Em uso (`sim/`):** aderência estatística com agrupamento de Cochran. |
| `numba/numba` | `c9240b816e81` | BSD-2-Clause | Avaliação JIT vs NumPy+LUT | **Não adotado:** NumPy vetorizado + lookup tables 6x6x6 já executam milhões de rodadas em segundos sem dependência `llvmlite`/LLVM. |
| `HypothesisWorks/hypothesis` | `b1841830afc2` | MPL-2.0 | Property-based testing Python | **Avaliado (dev-only):** só incluir em `sim/` se instalação offline via `uv` resolver sem conflitos; caso contrário usar gerador determinístico no `pytest`. |
| `emil-e/rapidcheck` (URL `rapidcheck/rapidcheck` inexistente/404) | `2c3c4365aca2` | BSD-2-Clause | Biblioteca C++ de property testing | **Não aplicável:** projeto voltado a C++, fora da stack Go/Python do T2. |
| `flyingmutant/rapid` (`pgregory/rapid` redireciona) | `6706a6fd8373` | MPL-2.0 | Biblioteca Go de property testing (`pgregory.net/rapid`) | **Não adotado (trade-off consciente):** manter `go.mod` com zero dependências externas usando `testing/quick` + geradores determinísticos stdlib. |
| `google/flatbuffers` | `5eb190f00005` | Apache-2.0 | Serialização binária zero-copy | **Não adotado:** JSON/JSONL/CSV já suprem auditoria legível e contratos HTTP sem passo extra de compilação `.fbs`. |
| `apache/arrow` | `b46313940c41` | Apache-2.0 | Formato colunar em memória / Parquet | **Não adotado nesta fase:** overhead nativo C++/`pyarrow` desproporcional para resumos agregados; histograma discreto resolve `10M` em O(tiers) bytes. |
| `semgrep/semgrep` | `f769b01a94fb` | LGPL-2.1 | Regras SAST locais (`.semgrep/t02-security-rules.yml`) | **Em uso:** gate offline obrigatório em `./scripts/t02/security-scan.sh`. |
| `github/codeql` | `da92276d2923` | MIT / CodeQL | Queries de análise semântica | **Referência:** CLI `codeql` ausente localmente neste host; registrado como limitação explícita. |

## 3. Análise Comparativa por Eixo Técnico

### 3.1 Organização de Modelos Matemáticos e Blind Math
- **`open-rgs`** impõe isolamento por construção: módulos de matemática recebem apenas um host com `rng_next` e parâmetros validados, sem acesso a `player_id`, saldo, histórico ou rede (`ts-math.ts`, `rng.ts`). O `assertPure` falha fechado antes de carregar código com `Math.random` ou `Date.now`.
- **Aplicação no CORE_ZERO:** estruturar `internal/mathsdk` com `ModelSpec` imutável, `SanitizeGameIntent` (allowlist + negação explícita de campos operacionais/autoritários) e Purity Gate combinando `SpecDigest` canônico SHA-256 + inspeção AST em `internal/model` (`go/parser`/`go/ast`) + testes de estado e replay. Documenta-se explicitamente que SHA-256 garante integridade de configuração e não substitui prova formal de pureza.

### 3.2 Versionamento e Recuperação Durável
- **`temporalio/sdk-go`** (`workflow/workflow.go:GetVersion`) resolve evolução segura de fluxos persistidos mantendo ramificações antigas para eventos já gravados.
- **Aplicação no CORE_ZERO:** o `RoundRecord` já persiste `ModelID`, `ModelVersion` e `ModelSpecDigest`. A evolução na Missão 09B exige `Registry.GetPinned(id, version, expectedSpecDigest)` no `settlePersistedRound` e nos fluxos de recovery, impedindo qualquer fallback para `latest` quando uma rodada histórica está sendo recuperada.

### 3.3 Exposição Segura (`PlayerView` / `STRIP_SECRETS`)
- **`boardgame.io`** implementa `PlayerView.STRIP_SECRETS` removendo `secret` e filtrando `players`. Embora simples, depender apenas de blacklist (`delete`) é frágil quando novos campos internos são adicionados.
- **Aplicação no CORE_ZERO:** pacote `internal/view` construindo DTOs por **allowlist positiva** (`PlayerRoundView`, `AdminRoundView`, `PublicModelView`, `VerificationMetadataView`, `SessionPublicView`), impedindo vazamento acidental de sementes ativas, tokens, `ParamsDigest` ou erros internos.

### 3.4 Simulação Vetorizada, Estatística e Datasets
- **`numpy` + `scipy` + `math-sdk`:** calcular média, variância, quantis, CDF, `CVaR` (cauda) e `ETL` (contribuição acima de 10x/40x/100x) via histograma exato de multiplicadores discretos (`payout_values`, `payout_counts`) em chunks limitados por memória (`--max-mem-mb`) permite processar **10.000.000 de rodadas** sem reter arrays de `float64` de 80 MiB na RAM e sem depender de `numba` ou `arrow`.
- **Formatos:** exportação reprodutível em **CSV** (planilhas/inspeção), **JSON** (relatórios completos + manifesto SHA-256 `verification.json`) e **JSONL** (streaming/auditoria por linha), preservando o aviso explícito de que aprovação estatística não equivale a certificação criptográfica.

### 3.5 Testes Baseados em Propriedades e Contratos Cross-Language
- **Go (`testing/quick`) + Python (`cross_verify` + `hypothesis` se disponível offline):** validar que a mesma semente determinística (`detrng` confinado a testes e `cmd/test-vectors`), nonce, parâmetros e `SpecDigest` canônico produzem resultados idênticos em Go e Python, preservando o gate `NO_DETRNG` nos binários operacionais e no novo `cmd/sim-report-server`.

## 4. Limitações Conhecidas

- A análise estática via AST cobre pacotes Go sob `internal/model` no momento do teste, devendo permanecer acoplada ao gate de CI.
- `codeql` CLI não está instalado localmente; a cobertura SAST offline apoia-se em `go vet`, `govulncheck`, `gosec`, `semgrep` e `bandit`.
