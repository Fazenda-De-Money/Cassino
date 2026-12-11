# 08 — Jogos Autorizados e Componentes Bloqueados

## 15 Demonstrações Autorizadas (`evidence/game-inventory-runtime.json`)

Todas testadas ao vivo em `:4122` com `HTTP 200`, **`0` iframes**, **`0` imagens quebradas** e **`0` `pageErrors`**:
- `/jogos/aviador-esmeralda`
- `/demos/obsidian-bull`, `/demos/guardian-lynx`, `/demos/jade-hare`, `/demos/lunar-rabbit`, `/demos/imperial-tiger`, `/demos/mines`, `/demos/wheel`, `/demos/jackpot`
- `/simulation/roulette_eu`, `/simulation/slots_3x1`, `/simulation/dice`, `/simulation/coinflip`, `/simulation/plinko`, `/simulation/limbo`

## Componentes Bloqueados Preservados (`evidence/blocked-routes.json` — `15/15 OK`)

- `/jogos/arcade/{plinko,lines,ways,cluster,scatter,parol-nights}`, `/demos/crash`, `/jogos/pg`: `0` iframes, `0` botões de jogada, aviso explícito de indisponibilidade.
- `/arcade/plinko/index.html`, `/arcade/lines/index.html`, `/arcade/parol-nights/index.html`: **`404`**.
- `POST /api/pg/launch`: **`410`**; `POST /api/play/arcade` sem CSRF: **`403`**; `POST /api/play/arcade` com `{ action: "crash_start" }`: **`410` (`ARCADE_CRASH_ISOLATED`)**.
- SSR `/catalog`: `0` referências a títulos bloqueados. Dinheiro real e campanhas financeiras permanecem bloqueados (`REAL_MONEY_ENABLED=false`).
