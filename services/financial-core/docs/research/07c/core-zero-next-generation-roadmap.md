# Roadmap Expandido — CORE_ZERO Next-Generation (Missão 07C)

Arquitetura de evolução modular local-first (100% créditos fictícios `FCRED`, sem dinheiro real e sem publicação remota automática), estruturada em 6 novos módulos sobre os serviços atuais dos Terminais 1–4.

## 1. Player Frontend Experimental
- **Arquitetura**: Shell `Next.js 16` App Router com camada BFF `server-only` (sessão via Ory Kratos + troca para JWT `player` aceito no `CORE_ZERO`), HUD DOM acessível (`React 19` + `Base UI` + Tailwind v4 OKLCH) acoplado ao palco gráfico isolado.
- **Stack**: `Next.js 16`, `React 19`, `PixiJS v8`, `TanStack Query`, `Zustand`, `Tailwind CSS v4`, `Vitest`.
- **Dependências**: Autenticação JWT do Terminal 1 (`BearerJWTAuth`), endpoints BFF no Terminal 3, APIs de rodada no Terminal 2.
- **Responsável**: **Terminal 3** (integração BFF/UI) com contratos dos **Terminais 1 e 2**.
- **Escopo**: Lobby de jogos fictícios, visualização em tempo real de `available_balance` e `reserved_balance` (`int64` `FCRED`), máquina de estados Two-Phase (`IDLE -> RESERVING -> PLAYING -> SETTLING -> RECONCILED`), suporte completo a teclado/leitor de tela (`AccessibilitySystem` + `prefers-reduced-motion`).
- **Critérios de aceite**: 0 segredos no browser, BOLA/IDOR bloqueado (`403` entre jogadores), 60 fps em desktop/mobile com recuperação de `webglcontextlost`, zero erros de `oxlint` (`no-raw-colors`, `jsx-a11y`).
- **Futuras PRs**: `PR-T03-PF-001` (Shell + BFF Kratos/JWT), `PR-T03-PF-002` (Canvas PixiJS v8 + AccessibilitySystem), `PR-T03-PF-003` (Máquina Two-Phase + testes Vitest/`pixelmatch`).
- **Riscos técnicos**: dessincronização entre estado visual e `wallet_reservations` após queda de rede; mitigado por reconcile no `/readyz`/retomada de sessão.

## 2. Game Rendering SDK
- **Arquitetura**: SDK TypeScript desacoplado que consome exclusivamente eventos visuais canônicos (`VisualOp`: `board`, `win`, `cascade`, `respin`, `feature`, `meter`) emitidos pelo motor `BlindMath` do Terminal 2, sem jamais calcular saldos ou RNG no cliente.
- **Stack**: `TypeScript`, `PixiJS v8` (`Application`, `Assets` bundles lazy, `Culler`, `GCSystem`), adaptador opcional `Phaser 4` somente para cenas com física/tilemap.
- **Dependências**: Contrato `VisualOp` e APIs do **Terminal 2**.
- **Responsável**: **Terminal 2** (contrato `VisualOp`) + **Terminal 3** (renderizadores e temas).
- **Escopo**: Loader progressivo de bundles, timeline determinística de animação orientada a `ops`, replay visual por histórico JSONL, overlay `AccessibilitySystem` automático e suíte de regressão visual `pixelmatch`.
- **Critérios de aceite**: paridade `opsTotal(ops) == multiplier` validada em teste unitário, renderização offline de replay de qualquer `Book`/`opsLog` sem backend ativo e liberação automática de texturas na troca de cena (`GCSystem`).
- **Futuras PRs**: `PR-T02-SDK-001` (Tipos `VisualOp` + adaptador timeline), `PR-T03-SDK-002` (Renderer PixiJS v8 + testes `pixelmatch`).
- **Riscos técnicos**: vazamento de VRAM em trocas rápidas de jogo; mitigado via `GCSystem` e `assets.unloadBundle`.

## 3. Simulation Studio
- **Arquitetura**: Ferramenta CLI + painel local offline para validação matemática e estatística pré-publicação inspirada em `@open-rgs/simulator` + `math-sdk/utils/rgs_verification.py`. Nunca altera RNG de produção nem implementa viés dinâmico.
- **Stack**: `TypeScript/Bun` (ou `Go`) + runner `WASM`/processos paralelos para Monte Carlo rápido + gerador de artefatos JSON/Mermaid.
- **Dependências**: Contrato `BlindMath` (`SimpleMath`/`ComplexMath`) do **Terminal 2**.
- **Responsável**: **Terminal 2**.
- **Escopo**: Execução de 10M+ rodadas sintéticas com `seed-expand`, relatório de RTP + IC 95%/99%, métricas de risco (`CVaR 0.1%`, `ETL 40x/10k`, desvio padrão, `maxWin`), extração automática de grafo Markov Mermaid, e geração de manifesto `verification.json` SHA-256.
- **Critérios de aceite**: rejeição automática (`exit != 0`) de pacotes fora da banda de RTP configurada, presença de `NaN`, ou divergência entre soma dos `VisualOp` e multiplicador final.
- **Futuras PRs**: `PR-T02-SIM-001` (Runner Monte Carlo + marcas `host.mark`), `PR-T02-SIM-002` (Métricas `CVaR`/`ETL`, grafo Markov Mermaid e manifesto SHA-256).
- **Riscos técnicos**: diferenças entre runtime WASM de simulação e runtime online; mitigado mantendo paridade estrita de arredondamento `int64`/`roundHalfEven`.

## 4. Central Control Plane
- **Arquitetura**: Plano de controle administrativo unificado consolidando autenticação AAL2 (`ory/kratos` Apache-2.0), autorização ReBAC (`openfga/openfga`), governança de endpoints webhook (`svix-webhooks` model) e visibilidade operacional read-only dos serviços 1–4.
- **Stack**: `Next.js 16` + `TanStack Table v9` + `Ory Kratos` + `OpenFGA` + `PostgreSQL` + `OpenTelemetry` W3C `traceparent`.
- **Dependências**: `/v1/*` + `/metrics` do Terminal 1; endpoints admin dos Terminais 2 e 4; Back-office base do Terminal 3.
- **Responsável**: **Terminal 3** (UI/AuthN/AuthZ) em coordenação com **Terminais 1 e 4**.
- **Escopo**: Gestão de políticas/limites fictícios, auditoria cross-service por `trace_id`, painel de reconciliações (`POST/GET /v1/reconciliations`), inspeção de outbox/webhooks com rotação `old_keys`, **preservando proibição absoluta de edição direta de saldo**.
- **Critérios de aceite**: 100% das rotas admin exigindo `aal2` + `OpenFGA HIGHER_CONSISTENCY`; YAML Matrix Tests passando no CI; latência de consulta de extrato por cursor `< 50 ms`.
- **Futuras PRs**: `PR-T03-CP-001` (Kratos AAL2 + OpenFGA schema), `PR-T03-CP-002` (Visão unificada Ledger/Reconciliação/Outbox/Trace).
- **Riscos técnicos**: escopo acidental em features OEL do Kratos; mitigado travando configuração apenas em métodos Apache-2.0 (`password`/`oidc`/`totp`/`webauthn`).

## 5. Automated QA Platform
- **Arquitetura**: Plataforma de verificação contínua 100% executável localmente no Linux Mint sem Docker obrigatório, orquestrando SAST, fuzzing stateful de contrato OpenAPI, chaos engineering de rede e testes de carga.
- **Stack**: `go test -race`, `go test -fuzz`, `uvx schemathesis`, `Shopify/toxiproxy` (Go nativo), `uvx semgrep`, `govulncheck`, `grafana/k6` (`mise`), mais `CodeQL` mantido nos workflows de CI.
- **Dependências**: `api/openapi.yaml` (corrigido contra `ST101`/`ST103`), scripts `scripts/local/*` (T1) e pipelines dos Terminais 2–4.
- **Responsável**: **Terminal 4** (gates de segurança/chaos) + **Terminal 1** (invariantes financeiras/contrato).
- **Escopo**: Pipeline local `make qa-all` criando instâncias efêmeras em portas aleatórias (sem afetar `127.0.0.1:8080`), rodando `schemathesis` (`examples,coverage,fuzzing,stateful`), `toxiproxy` (Redis down + PG latency + pós-chaos `POST /v1/reconciliations`), `semgrep` e `k6`.
- **Critérios de aceite**: `0` findings SAST, `0` erros `5xx` (`ST101`), `0` status não documentados (`ST103`), `discrepancy_count == 0` pós-chaos e `checks rate==100%` no `k6`.
- **Futuras PRs**: `PR-T01-QA-001` (Fix `ST101`/`ST103` no T1), `PR-T04-QA-002` (Harness `toxiproxy` + `schemathesis` + `semgrep` local).
- **Riscos técnicos**: falsos positivos em fuzzing stateful sem `links:` explícitos no OpenAPI; mitigado declarando `links:` nas rotas `wallets -> reservations -> capture/release`.

## 6. Local Release Manager
- **Arquitetura**: Orquestrador CLI local responsável por empacotar, validar pré-condições de merge/release entre as 4 worktrees (`T1..T4`), gerenciar portas loopback dedicadas (`127.0.0.1`), verificar limites de commit (`<= 500` linhas), criar Git bundles incrementais e checar saúde integrada antes de qualquer publicação manual pelo dono.
- **Stack**: `Bash` + `Go`/`Python` + `git bundle` + `mise` + `ss`/`curl`/`psql`, zero dependência externa ou daemon remoto.
- **Dependências**: Convenções `scripts/local/*.sh` (`PR-T01-005`) e manifestos `docs/pending-prs/terminal-*/`.
- **Responsável**: **Terminal 1** (governança de release do Financial Core) compartilhado como padrão com **T2/T3/T4**.
- **Escopo**: `preflight` (portas livres, `git diff --check`, commits `<= 500` linhas, licença/`NOTICE` check, Semgrep), geração automática de manifestos de PRs locais, backup via `git bundle create` com timestamps não destrutivos e smoke test E2E entre os 4 serviços locais.
- **Critérios de aceite**: bloqueio automático de commit > 500 linhas ou exposição `0.0.0.0`, verificação 100% de integridade via `git bundle verify` e confirmação `REMOTE_PUSH_COUNT = 0`.
- **Futuras PRs**: `PR-T01-REL-001` (Script local `release-preflight.sh` + validador de manifests), `PR-T01-REL-002` (Smoke E2E cross-terminal `T1+T2+T3+T4`).
- **Riscos técnicos**: conflito de porta ou estado sujo entre múltiplos terminais rodando localmente; mitigado por catálogo fixo de portas loopback por terminal e recusa segura (`port_in_use`) sem `kill` de processos externos.
