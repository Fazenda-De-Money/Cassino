# 06 — Disponibilidade e Reconciliação de Jogos (22 Títulos + PGSoft)

- **Jogos Ativos Autorizados (`AVAILABLE_DEMO`):** `15`
- **Títulos Bloqueados no Catálogo Reconciliado (`LICENSE_BLOCKED` + `SECURITY_BLOCKED`):** `7` (`6` Arcade H5 + `1` Trajetória Crash)
- **Títulos Legado Quarentenados Adicionais:** `10` PGSoft H5 (`/jogos/pg` indisponível, `/api/pg/launch = 410`)
- **Iframes 404 Remanescentes (`BROKEN_IFRAMES_REMAINING`):** **`0`**

| GAME_ID | GAME_NAME | ROUTE | IFRAME_SOURCE | SOURCE_REPOSITORY | LICENSE_STATUS | ASSET_PROVENANCE | SECURITY_STATUS | AVAILABILITY_STATUS |
|---|---|---|---|---|---|---|---|---|
| aviador-esmeralda | Aviador Esmeralda | `/jogos/aviador-esmeralda` | `NONE` | `CATALOG_V1 / Internal` | OWNED_INTERNAL | Pass (assets locais) | AUTHORIZED | **AVAILABLE_DEMO** |
| obsidian-bull | Touro Obsidiana | `/demos/obsidian-bull` | `NONE` | `Local Asset Package` | OWNED_INTERNAL | Pass (/art/obsidian-bull-13d3) | AUTHORIZED | **AVAILABLE_DEMO** |
| imperial-tiger | Tigre Imperial 3×3 | `/demos/imperial-tiger` | `NONE` | `Local Asset Package` | OWNED_INTERNAL | Pass (/art/emerald) | AUTHORIZED | **AVAILABLE_DEMO** |
| jade-hare | Lebre de Jade | `/demos/jade-hare` | `NONE` | `Local Asset Package` | OWNED_INTERNAL | Pass (/art/games/jade-hare) | AUTHORIZED | **AVAILABLE_DEMO** |
| guardian-lynx | Guardião Lynx | `/demos/guardian-lynx` | `NONE` | `Local Asset Package` | OWNED_INTERNAL | Pass (/art/games/guardian-lynx) | AUTHORIZED | **AVAILABLE_DEMO** |
| lunar-rabbit | Coelho Lunar 3-4-3 | `/demos/lunar-rabbit` | `NONE` | `Local Asset Package` | OWNED_INTERNAL | Pass (/art/catalog/lunar-rabbit) | AUTHORIZED | **AVAILABLE_DEMO** |
| roulette_eu | Roleta Europeia | `/simulation/roulette_eu` | `NONE` | `Internal Sim Engine` | OWNED_INTERNAL | Pass (CATALOG_V1) | AUTHORIZED | **AVAILABLE_DEMO** |
| slots_3x1 | Cilindros 3×1 | `/simulation/slots_3x1` | `NONE` | `Internal Sim Engine` | OWNED_INTERNAL | Pass (CATALOG_V1) | AUTHORIZED | **AVAILABLE_DEMO** |
| dice | Dado D6 | `/simulation/dice` | `NONE` | `Internal Sim Engine` | OWNED_INTERNAL | Pass (CATALOG_V1) | AUTHORIZED | **AVAILABLE_DEMO** |
| coinflip | Cara ou Coroa | `/simulation/coinflip` | `NONE` | `Internal Sim Engine` | OWNED_INTERNAL | Pass (CATALOG_V1) | AUTHORIZED | **AVAILABLE_DEMO** |
| plinko | Pirâmide Plinko | `/simulation/plinko` | `NONE` | `Internal Sim Engine` | OWNED_INTERNAL | Pass (CATALOG_V1) | AUTHORIZED | **AVAILABLE_DEMO** |
| limbo | Multiplicador Alvo | `/simulation/limbo` | `NONE` | `Internal Sim Engine` | OWNED_INTERNAL | Pass (CATALOG_V1) | AUTHORIZED | **AVAILABLE_DEMO** |
| mines | Mines Esmeralda | `/demos/mines` | `NONE` | `Local Demo Component` | OWNED_INTERNAL | Pass (/art/catalog/mines) | AUTHORIZED | **AVAILABLE_DEMO** |
| wheel | Roda Esmeralda | `/demos/wheel` | `NONE` | `Local Demo Component` | OWNED_INTERNAL | Pass (/art/catalog/wheel) | AUTHORIZED | **AVAILABLE_DEMO** |
| jackpot | Anel Jackpot | `/demos/jackpot` | `NONE` | `Local Demo Component` | OWNED_INTERNAL | Pass (/art/catalog/jackpot) | AUTHORIZED | **AVAILABLE_DEMO** |
| arcade-plinko | Plinko (Arcade) | `/jogos/arcade/plinko` | `REMOVED (was /arcade/plinko/index.html)` | `https://github.com/AnsonH/plinko-game.git @ 3c9b61a1` | LICENSE_BLOCKED | Thumb local; bundle terceiro não baixado | NO_IFRAME_UNAVAILABLE | **LICENSE_BLOCKED** |
| arcade-lines | Lines (Arcade) | `/jogos/arcade/lines` | `REMOVED (was /arcade/lines/index.html)` | `https://github.com/engineio/web-sdk.git @ 1843d60c` | LICENSE_BLOCKED | Thumb local; bundle terceiro não baixado | NO_IFRAME_UNAVAILABLE | **LICENSE_BLOCKED** |
| arcade-ways | Ways (Arcade) | `/jogos/arcade/ways` | `REMOVED (was /arcade/ways/index.html)` | `https://github.com/engineio/web-sdk.git @ 1843d60c` | LICENSE_BLOCKED | Thumb local; bundle terceiro não baixado | NO_IFRAME_UNAVAILABLE | **LICENSE_BLOCKED** |
| arcade-cluster | Cluster (Arcade) | `/jogos/arcade/cluster` | `REMOVED (was /arcade/cluster/index.html)` | `https://github.com/engineio/web-sdk.git @ 1843d60c` | LICENSE_BLOCKED | Thumb local; bundle terceiro não baixado | NO_IFRAME_UNAVAILABLE | **LICENSE_BLOCKED** |
| arcade-scatter | Scatter Pays (Arcade) | `/jogos/arcade/scatter` | `REMOVED (was /arcade/scatter/index.html)` | `https://github.com/engineio/web-sdk.git @ 1843d60c` | LICENSE_BLOCKED | Thumb local; bundle terceiro não baixado | NO_IFRAME_UNAVAILABLE | **LICENSE_BLOCKED** |
| arcade-parol-nights | Parol Nights (Arcade) | `/jogos/arcade/parol-nights` | `REMOVED (was /arcade/parol-nights/index.html)` | `https://github.com/minterwelon-dev/Parol-Nights--Slots-Game.git @ 09a38956` | LICENSE_BLOCKED | Thumb local; bundle terceiro não baixado | NO_IFRAME_UNAVAILABLE | **LICENSE_BLOCKED** |
| crash | Trajetória Crash | `/demos/crash` | `NONE` | `Internal Quarantined` | SECURITY_BLOCKED | Aviso quarentena sem Banca/Aviador | SECURITY_BLOCKED | **SECURITY_BLOCKED** |
| pgsoft-h5-10 | Bundles PGSoft H5 (10 títulos legado) | `/jogos/pg` | `NONE (/api/pg/launch = 410)` | `services/pgsoft-h5 (removed)` | LICENSE_BLOCKED | Quarantined legacy removed | SECURITY_BLOCKED | **DISABLED** |
