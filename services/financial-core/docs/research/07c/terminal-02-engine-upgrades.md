# Plano de Upgrades — Terminal 2: Game Engine & RNG (`CORE_ZERO` Missão 07C)

Plano destinado ao **Terminal 2 (Game Engine e RNG)** com base na análise de código do Grupo C e Grupo A (`open-rgs`, `math-sdk`, `temporalio/sdk-go`, `boardgame.io`, `nakama`, `vfair-games`, `virtual-casino-simulator`), sem modificar diretamente sua worktree.

## 1. Oportunidades Identificadas
1. **Arquitetura Blind Math + Purity Gate (`P0`)**: isolar completamente o motor matemático do saldo monetário, moedas e I/O/relógio/rede, habilitando verificação SHA-256 determinística do artefato.
2. **RNG Fail-Closed + Commit Auditável (`P0`)**: garantir uso estrito de CSPRNG em runtime, proibição de fallback inseguro em produção e registro encadeado por SHA-256 de cada rodada.
3. **Resiliência Two-Phase Saga + `GetVersion` (`P1`)**: evitar reservas pendentes no `CORE_ZERO` após queda do worker do jogo garantindo `Capture` ou `Release` antes do TTL (`300s`), com evolução compatível para sessões longas.
4. **Contrato Visual Desacoplado (`Ops`) + Ocultação de Segredos (`P2`)**: emitir operações visuais auditáveis (`opsTotal == multiplier`) e filtrar segredos (`STRIP_SECRETS`) em jogos turn-based/multiplayer.
5. **Simulation Studio & Gates Estatísticos (`P3`)**: integrar verificação de Monte Carlo (RTP + IC 95%/99%), risco de cauda (`CVaR`, `ETL`) e cadeia de Markov automática antes de publicar qualquer jogo no catálogo local.

## 2. Referências Específicas de Código
- **`open-rgs/open-rgs`**: `packages/contract/src/{index.ts,ops.ts}`, `packages/core/src/{ts-math.ts:160-384,rng.ts:35-74,orchestrator.ts:231-259,audit-log.ts:74-172,wasm-math.ts,math-pool.ts}`, `packages/simulator/src/{simulate.ts,flow.ts,wasm-batch.ts}`.
- **`engineio/math-sdk`**: `src/state/state.py`, `src/events/events.py`, `src/write_data/write_data.py:283-295`, `utils/rgs_verification.py:34-439`, `optimization_program/src/main.rs`.
- **`temporalio/sdk-go`**: `workflow/workflow.go:511-763` (`GetVersion`, `SideEffect`, `GetRandomStream`), `worker/worker.go:164-209` (`WorkerReplayer`), `contrib/tools/workflowcheck`.
- **`boardgameio/boardgame.io`**: `src/core/{flow.ts,player-view.ts:14-38,reducer.ts:381-736}`, `src/master/master.ts:198-301`.
- **`heroiclabs/nakama`**: `server/session_registry.go:75-184`, `server/match_handler.go:179-202`.
- **`andreivorobiev/virtual-casino-simulator`**: `casino/core/request_player.py` (`sanitize_game_intent`), `casino/core/simple_game.py:13-80`.

## 3. Soluções Propostas
1. Implementar contrato `BlindMath` (`SimpleMath` e `ComplexMath`) onde `SpinContext` recebe apenas modo/parâmetros, retornando multiplicador inteiro/racional + lista `VisualOp`; bloquear `Math.random`/relógio/rede em build/load (`assertPure`) e calcular `mathContentHash` SHA-256.
2. Padronizar `CryptoRng` fail-closed em runtime + `seed-expand` (`sfc32` em escopo isolado) exclusivo para testes/replay offline de pacotes aprovados; incluir sanitização `sanitize_game_intent` na borda API descartando qualquer campo de resultado/payout enviado pelo cliente.
3. Modelar rodadas complexas com serialização por sessão (`runLocked`), persistência estilo `withDeferredClose` e fluxo Saga (`Reserve` -> execução -> `Capture` | compensação `Release`) usando `Idempotency-Key` determinística (`roundID:step`). Coordenar com Terminal 1 a regra de liquidação para `win > bet`.
4. Emitir eventos de `audit_log` hash-chained (`prevHash`, `mathVersion`, `mathContentHash`, `reservationID`) + métricas Prometheus `rgs_round_duration_seconds`, `rgs_bets_minor_total`, `rgs_wins_minor_total`.
5. Criar CLI offline de Simulation Studio inspirada em `@open-rgs/simulator` + `math-sdk/utils/rgs_verification.py` calculando RTP, desvio padrão, `CVaR 0.1%`, `ETL` e gerando `verification.json` SHA-256 + grafo Mermaid.

## 4. Ordem de Implementação
1. Definir contrato `BlindMath` + `sanitize_game_intent` + Purity Gate estático.
2. Implementar `CryptoRng` fail-closed + `audit_log` hash-chained + adapter `CORE_ZERO` Two-Phase com `Idempotency-Key` determinística.
3. Fechar contrato `win > bet` com Terminal 1 e implementar suíte de conformidade inspirada em `@open-rgs/adapter-test-kit`.
4. Implementar `ComplexMath` + `withDeferredClose`/Saga + `PlayerView.STRIP_SECRETS` para jogos multi-etapa.
5. Construir CLI offline de Simulation Studio (Monte Carlo >= 10M rodadas + gates `CVaR`/`ETL` + Mermaid).

## 5. Dependências
- API ativa do Terminal 1 em `http://127.0.0.1:8080` (`integration-contract.md`, moeda `FCRED`, `role=service`).
- Definição conjunta com Terminal 1 sobre credenciamento de `payout` quando `win > bet`.

## 6. Testes Necessários
- Teste negativo provando rejeição de módulo matemático que tente acessar RNG inseguro, clock, ambiente ou rede.
- Testes de conformidade Two-Phase: reserva -> queda do RGS -> recuperação via `Release`/reconciliação sem saldo preso nem débito duplicado.
- Replay determinístico (`seed-expand` / `WorkerReplayer`) reproduzindo 100% os resultados históricos após upgrade de versão.
- Simulação estatística de pelo menos `1.000.000` rodadas validando paridade `opsTotal(ops) == settledMultiplier` e RTP dentro do IC 99%.

## 7. Metas Mensuráveis
- **0%** de acoplamento direto do motor matemático com banco/saldo do jogador (enforcement em compile/load time).
- **100%** das rodadas auditáveis por `mathVersion + mathContentHash + reservationID + prevHash`.
- **0** reservas órfãs permanecendo `PENDING` após timeout/crash simulado do worker.

## 8. Sugestão de Fatiamento em Futuras PRs
- `PR-T02-NEXT-01`: Interface `BlindMath`, Purity Gate e `sanitize_game_intent` na borda HTTP/WS.
- `PR-T02-NEXT-02`: `CryptoRng` fail-closed + `AuditLog` hash-chained + adapter Two-Phase `CORE_ZERO` com conformance kit.
- `PR-T02-NEXT-03`: Suporte `ComplexMath`, `DeferredClose`/Saga e `PlayerView` com ocultação de segredos.
- `PR-T02-NEXT-04`: Simulation Studio CLI (Monte Carlo, `CVaR`/`ETL`, Markov Mermaid e sidecar SHA-256).
