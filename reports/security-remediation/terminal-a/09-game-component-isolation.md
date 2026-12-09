# 09 — Isolamento dos Componentes de Jogo Afetados (Onda 0I)

- **Commits:** `d2fcfa37` (Arcade Crash), `a9fe6581` (remoção rota `admin/risk`), `7541814b` (regras Semgrep).
- **Achados:** `AUDIT-A-CRIT-008` (`CONTAINED`), `AUDIT-A-HIGH-009` (`CONTAINED`).

## 1. Isolamento do Arcade Crash (`d2fcfa37`)

- **Problema original:** `startCrashRound` gerava e retornava `crashPointX100` antecipadamente ao cliente, e `settleCrashRound` aceitava `cashedOutAtX100` enviado pelo navegador.
- **Ação aplicada:**
  - `apps/player/src/lib/server/arcade-round-engine.ts`: `startCrashRound` e `settleCrashRound` desabilitados fail-closed com erro `ARCADE_CRASH_ISOLATED`.
  - `apps/player/src/app/api/play/arcade/route.ts`: ações `crash_start` e `crash_cashout` retornam `HTTP 410` (`ARCADE_CRASH_ISOLATED`).
  - `apps/player/src/components/portfolio-10d1/demos/CrashVisualDemo.tsx`: componente interativo local de crash substituído por banner de isolamento apontando para o jogo oficial `Aviador`.
  - Adicionado `apps/player/tests/unit/security-crash-isolation.test.ts` garantindo `HTTP 410` e ausência de `crashPointX100`.

## 2. Superfície `admin-risk-store` e Preservação do Game Engine Go

- **Superfície remota:** endpoint `/api/admin/risk` removido (`a9fe6581`); rotas `/api/simulations`, `/api/poc-13d1/*` e `/api/game-lab-13d2/*` agora exigem sessão + Origin (`47c2aea5`).
- **Pendência `AUDIT-A-HIGH-009`:** `admin-risk-store.ts` ainda lê arquivo JSON local em runtime; requer congelamento definitivo em build imutável assinado (`Catalog V1`) em onda subsequente.
- **Game Engine Go intacto:** RNG CSPRNG, matemática dos jogos e contratos congelados não foram modificados (`go vet` e `go test -race -count=1 ./api/... ./cmd/... ./internal/...` **100% PASS**).
- **Proteção Semgrep (`7541814b`):** adicionadas regras bloqueando `isinfluencer`, `/api/admin/risk`, `COREZERO-ADMIN`, `crashPointX100` e `cashedOutAtX100` em `apps/player/src`.
