# 03 — Aceitação Live do Player, Identidade Visual & Navegação de Jogos

## 1. Revisão Visual e Identidade Canônica (`127.0.0.1:3522`)

Validado com Chrome Headless em desktop (`1440x900`) e mobile (`390x844`) autenticado:
- **Identidade única:** `<title>Esmeralda Bet — Experiência Interativa</title>`, `headerCount = 1`, `legacySvgCount = 0`, `mobileOverflow = 0px`.
- **Logos e Ícones HTTP 200:** `/brand/esmeralda-logo.webp`, `/brand/esmeralda-simbolo.webp`, `/brand/esmeralda-wordmark.webp`, `/icon.png`, `/apple-icon.png` todos servidos em HTTP `200`.
- **Imagens lazy na Home:** `brokenImages` no primeiro frame antes de rolar listou apenas imagens com `loading="lazy"` abaixo da dobra (`/art/arcade/*`, `/art/catalog/*`); sonda HTTP direta confirmou **`200`** para todas.
- **Páginas visitadas (status `200`, `pageErrors = 0`):** `/account`, `/account/preferences`, `/account/security`, `/account/notifications`, `/wallet/deposit`, `/favorites`, `/recent`, `/catalog`, `/design-lab/preloader`.

## 2. Navegação de Jogos — Todos os 15 Títulos Autorizados (§08)

Testados em Chrome real com query `?from=<origem>`, recarregamento (`page.reload`) após carregar o jogo, verificação do destino de saída (`useGameReturnHref()` / `resolveGameReturn()`) e proteção contra open-redirect (`?from=https://evil.example/` -> `/catalog`):

| # | GAME_ID | Rota Testada | Origem `?from=` | Destino Pós-Reload | Open-Redirect Guard | Status |
|---|---|---|---|---|---|---|
| 1 | `obsidian-bull` | `/demos/obsidian-bull` | `/` | `/` | `/catalog` | **PASS** |
| 2 | `imperial-tiger` | `/demos/imperial-tiger` | `/catalog?cat=destaques` | `/catalog?cat=destaques` | `/catalog` | **PASS** |
| 3 | `jade-hare` | `/demos/jade-hare` | `/favorites` | `/favorites` | `/catalog` | **PASS** |
| 4 | `guardian-lynx` | `/demos/guardian-lynx` | `/recent` | `/recent` | `/catalog` | **PASS** |
| 5 | `lunar-rabbit` | `/demos/lunar-rabbit` | `/catalog?cat=slots` | `/catalog?cat=slots` | `/catalog` | **PASS** |
| 6 | `mines` | `/demos/mines` | `/` | `/` | `/catalog` | **PASS** |
| 7 | `wheel` | `/demos/wheel` | `/catalog` | `/catalog` | `/catalog` | **PASS** |
| 8 | `jackpot` | `/demos/jackpot` | `/favorites` | `/favorites` | `/catalog` | **PASS** |
| 9 | `aviador-esmeralda` | `/jogos/aviador-esmeralda` | `/catalog` | `/catalog` | `/catalog` | **PASS** |
| 10 | `coinflip` | `/simulation/coinflip` | `/` | `/` | `/catalog` | **PASS** |
| 11 | `dice` | `/simulation/dice` | `/catalog` | `/catalog` | `/catalog` | **PASS** |
| 12 | `roulette_eu` | `/simulation/roulette_eu` | `/recent` | `/recent` | `/catalog` | **PASS** |
| 13 | `slots_3x1` | `/simulation/slots_3x1` | `/favorites` | `/favorites` | `/catalog` | **PASS** |
| 14 | `plinko` | `/simulation/plinko` | `/catalog?cat=outros` | `/catalog?cat=outros` | `/catalog` | **PASS** |
| 15 | `limbo` | `/simulation/limbo` | `/catalog` | `/catalog` | `/catalog` | **PASS** |

- Nenhum título retornou para `/mobile-shell-preview/*` ou shell legado; `pgsoft-h5` permanece fora da navegação canônica (`BLOCKED`).
- Verificação extra de clique real no botão Voltar e `page.goBack()` confirmada na bateria anterior (`navPassed: true`).
