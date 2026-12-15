# NobreBet | Aviador (Crash) — Arquitetura e Guia Técnico

## 1. Visão Geral
Implementação nativa do jogo **Crash / Aviador Nobre** na identidade visual **NobreBet Grafite & Bronze** (`#121212`, `#1C1E21`, `#25282C`, `#B88245`, `#E4B779`, `#F2EDE7`), operando exclusivamente em ambiente local demonstrativo (`LOCAL_ONLY=TRUE`, `REAL_MONEY_ENABLED=FALSE`) com créditos fictícios **FCRED**.

## 2. Repositórios Estudados e Governança de Licenças
| Repositório | Licença | O que foi aproveitado |
| --- | --- | --- |
| `VitinnCZK/orbita-crash` | MIT | Renderização 60fps desacoplada do React, partículas de propulsão, explosão no crash e sincronização cliente-servidor |
| `Laksidecloudz/aviator-clone` | MIT | Curva exponencial, `SoundEngine` via WebAudio, histórico de rodadas e modal Provably Fair |
| `palveeen22/aviator-game` | MIT | Separação modular entre motor gráfico (`GameCanvas`), `BetPanel`, `HistoryBar` e `ResultToast` |
| `victor-dias-dev/Crash-Game` | MIT | Decomposição de controles de aposta (`StakeInput`, `AutoCashout`, ações primárias) e travas por estado |
| `AleeLaguardia/aviator-simulator` | Sem licença (apenas referência conceitual) | Estrutura conceitual de camadas de desenho (`background`, `curve`, `particles`, `plane`); nenhum código ou asset copiado |

> Nenhum sprite, áudio ou marca proprietária foi copiado. Todos os gráficos (avião, curva, partículas, explosões) são desenhados em Canvas 2D nativo e os efeitos sonoros são sintetizados via WebAudio API.

## 3. Componentes Desenvolvidos (`apps/player/src/components/crash/`)
- **`CrashGameCanvas.tsx`**: motor gráfico Canvas 2D 60fps desacoplado do ciclo de renderização do React (`requestAnimationFrame` + atualização direta do multiplicador via `ref`), curva exponencial suave, avião grafite/bronze tangente à trajetória, partículas aditivas (`globalCompositeOperation = 'lighter'`), flash de cashout e explosão de crash. Respeita `prefers-reduced-motion`.
- **`CrashBetPanel.tsx`**: painel compacto e sensível ao estado da rodada (`idle`, `placing`, `flying`, `cashing`, `resolved`), alternância `Manual` / `Auto` (Auto Cashout), botões `−`/`+`, presets rápidos (`1 F`, `5 F`, `10 F`, `25 F`, `50 F`) e botão primário **Apostar / Retirar**.
- **`CrashHistoryBar.tsx`**: faixa horizontal compacta com multiplicadores recentes em `tabular-nums`, coloridos por faixa (`< 2,5×`, `2,5×–9,99×`, `>= 10×`).
- **`CrashWinPopups.tsx`**: 3 níveis de vitória (Normal `< 2,5×`, Relevante `2,5×–5×`, Excepcional `> 5×`) + derrota discreta, disparados exclusivamente após confirmação do servidor (`state === "SETTLED"`), sem bloquear controles.
- **`ProvablyFairModal.tsx`**: exibe `serverSeedHash`, `clientSeed`, `nonce`, regras de demonstração, controle de som e botão de revelação/rotação da semente (`/api/aviador/seed/reveal`) com conferência SHA-256 local (`sha256OfHexSeed`).
- **`CrashSoundController.ts`**: sintetizador WebAudio 100% offline/CSP-safe (decolagem, pitch dinâmico do motor, cashout em 3 intensidades e crash).

## 4. Integração com Game Engine e Financial Core
- **Game Engine Go (`internal/engine/crash.go`, `internal/httpapi/crash_handlers.go`):** autoridade única sobre sorteio do crash, relógio do voo (`started_at_unix_ms`, `server_now_unix_ms`, `growth_per_ms`), cashout manual/automático e commit-reveal SHA-256.
- **BFF Player (`apps/player/src/app/api/aviador/*`):** mantém integralmente os endpoints `/api/aviador/state`, `/api/aviador/rounds`, `/api/aviador/rounds/[roundId]?wait_ms=7000` (HTTP Long-Polling), `/api/aviador/rounds/[roundId]/cashout` e `/api/aviador/seed/reveal`.
- **Financial Core (`/api/wallet`):** fonte única da verdade de saldo em `FCRED`; o frontend nunca liquida ou calcula saldos de forma autônoma (exceto no modo demonstração isolado quando explicitamente acionado sem sessão).

## 5. Como Executar e Testar Localmente
```bash
# 1. Build e testes do Player
cd apps/player
npx tsc --noEmit
npx eslint src/components/crash/ src/components/aviador-esmeralda/AviadorEsmeraldaGame.tsx
npx vitest run tests/unit/aviador-game.test.tsx tests/unit/aviador-bff.test.ts tests/unit/aviador-flight-math.test.ts tests/unit/crash-components.test.tsx

# 2. Acessar localmente
# http://127.0.0.1:4822/jogos/aviador-esmeralda
```

## 6. Limitações Conhecidas
- **Protocolo em tempo real:** o NobreBet utiliza HTTP Long-Polling sincronizado pelo relógio do servidor (`offsetRef`), não WebSockets dedicados — mantido intencionalmente para preservar a arquitetura oficial sem criar um servidor paralelo.
- **Auto Bet em sequência:** propositalmente desabilitado por regra de jogo responsável (apenas Auto Cashout por voo é suportado).
- **Ambiente:** exclusivamente local/demonstrativo (`FCRED`), sem dinheiro real.
