# Inventário Público de Provedores — Referência 7bet (`game-architecture`)

> **Escopo e Postura Epistêmica:** Documento estritamente de pesquisa (`RESEARCH ONLY`, navegação pública sem autenticação). Separa **Fatos Observados** (respostas HTTP, fragmentos CMS e JSON público `/api/games/all`) de **Hipóteses / Inferências** (associação de IDs numéricos a marcas por prefixo de `gameCode` e rotas de catálogo). A inspeção do navegador não revela o backend privado dos provedores.

---

## 1. Metodologia e Fontes Públicas Coletadas

- **Alvo principal:** `https://7bet.lt/en/casino` (`HTTP/2 200`, Playwright + Chromium headless em navegação anônima normal).
- **Endpoint público de catálogo carregado pela SPA:** `GET https://7bet.lt/api/games/all` (`HTTP 200`, `application/json`, `5.123` jogos indexados).
- **Fragmentos CMS públicos:**
  - `/cms/content/seo-text/common-seo/provider-links.html` (`48` tags `<img>` / `43` links únicos).
  - `/cms/content/static-game-slider/live-games.html` (`21` cards Live Casino).
  - `/cms/content/seo-text/casino/extra-casino-pages-icons.html` (`6` categorias principais).
- **Teste de rota de demonstração:** `GET https://7bet.lt/en/games/play-n-go-book-of-dead/demo` (`HTTP 200` no documento shell, sem autenticação).

---

## 2. Métricas Agregadas do Catálogo Público (Fatos Observados)

| Dimensão | Valor Observado | Observação |
|---|---:|---|
| Total de jogos em `/api/games/all` | `5.123` | Array `games` com `40+` campos por registro |
| IDs numéricos únicos (`provider`) | `32` | Inclui IDs positivos e negativos (`-13` a `121`) |
| Registros com `supplier != provider` | `757` | Evidência estrutural de agregação multi-fornecedor |
| `parentGameCategory` | `casino: 4.484` · `liveCasino: 620` · `sportBetting: 19` | Soma exata `5.123` |
| `childGameCategory` | `slots: 4.392` · `blackjack: 462` · `other: 85` · `roulette: 73` · `baccarat: 68` · `poker: 21` · `tableGame: 12` · `virtualsport: 4` · `bingo: 3` · `betting: 3` | Soma exata `5.123` |
| Compatibilidade (`desktop`, `mobile`) | `(true, true): 5.121` · `(true, false): 2` | `99,96%` multiplataforma |
| `freeRounds` | `true: 2.899` · `false: 2.224` | Flag de suporte a rodadas promocionais no catálogo |
| `hideBeforeUserValidated` | `true: 422` · `false: 4.701` | Ocultação seletiva até validação do usuário |
| `jackpotGame` / `freeSpins` / `freeMoney` | `false: 5.123` / `false: 5.123` / `null: 5.123` | Flags uniformemente inativas/nulas no snapshot |
| `rtp` preenchido | `4.929 / 5.123` (`min: 0.6495`, `max: 99.67`) | Mistura de escala decimal (`0.9615`) e percentual (`99.67`) |

---

## 3. Inventário dos 32 IDs de Provedores / Agregadores em `/api/games/all`

Na coluna **Marca / Agregador**, somente o ID `2` (`airdice`, rota explícita `/casino/airdice?providers=2`) e os prefixos `PPN`/`ISB_`/`EV`/`W`/`EGTA`/`YG`/`SPO_`/`SuL_All_` ligados a textos de galeria e thumbnails `provider-id-<id>` têm vínculo direto em HTML público; os demais vínculos de marca são **inferências** baseadas nos prefixos de `gameCode` (campo `name`) e nos rótulos de `provider-links.html`.

| ID | Jogos | Subcategorias Observadas | Exemplos Verbatim (`gameCode` / Títulos) | Marca / Agregador (Fato vs Inferência) |
|---:|---:|---|---|---|
| `116` | `1.047` | `slots: 651`, `blackjack: 357`, `roulette: 16`, `baccarat: 13`, `other: 10` | `PPNSweetRushBonanza`, `PPNGatesofOlympus1000`, `PPNLIVESweetBonanzaCandyL`, `PPNMegaWheel` | **Inferência:** Pragmatic Play & Pragmatic Play Live (`PPN*`, `provider-id-116`) |
| `47` | `619` | `slots: 605`, `roulette: 4`, `blackjack: 4`, `poker: 2`, `tableGame: 2`, `baccarat: 2` | `ISB_BF_EnergyFruits`, `ISB_BF_RoyalWin`, `ISB_S_BigX`, `ISB_S_RespinJoker` | **Inferência:** Hub iSoftBet (`ISB_*`) agregando BF Games (`ISB_BF_*`) e SYNOT (`ISB_S_*`) |
| `23` | `471` | `slots: 279`, `blackjack: 85`, `baccarat: 45`, `other: 29`, `roulette: 24`, `poker: 9` | `EVR_DragonsFireMegaways`, `EVN_LostRelics`, `EV_CrazyTime`, `EV_XXXTremeLightningRoulette` | **Inferência:** Evolution Group agregando Evolution (`EV_*`), Red Tiger (`EVR_*`) e NetEnt (`EVN_*`) |
| `3` | `470` | `slots: 450`, `blackjack: 9`, `tableGame: 3`, `bingo: 3`, `poker: 3`, `roulette: 1`, `other: 1` | `PGMerlinJourneyofFlame`, `PGScrollofSeth`, `PGUndefeatedXerxes`, `PGSecretofDead` | **Inferência:** Play'n GO (`PG*`) |
| `121` | `368` | `slots: 366`, `roulette: 2` | `WHotSlot777CashOutGrandDiamondEdition`, `W12Coins`, `W25CoinsSantasJackpots` | **Inferência:** Wazdan (`W*`, `provider-id-121`) |
| `95` | `261` | `slots: 247`, `roulette: 8`, `poker: 6` | `EGTAztecForest`, `EGTCaramelHot`, `EGT20DazzlingHot`, `EGTHotDeco` | **Inferência:** Amusnet / EGT (`EGT*`) |
| `9` | `191` | `slots: 191` | `YGHadesGigablox`, `YGFootballGlory`, `YGPiggyPop`, `YGARRR10kWays` | **Inferência:** Yggdrasil (`YG*`) |
| `-5` | `165` | `slots: 165` | `SPO_HS_BennyTheBeer96`, `SPO_HS_GladiatorLegends94`, `SPO_HS_MagicPiggy94` | **Inferência:** Agregador Spinoro (`SPO_*`) distribuindo Hacksaw (`HS_*`) |
| `83` | `161` | `slots: 161` | `NCRoadRageLow`, `NCDDayLow`, `NCUgliestCatchLow`, `NCJingleBallsLow` | **Inferência:** Nolimit City (`NC*`, builds `*Low` de RTP) |
| `30` | `151` | `slots: 151` | `endHellHot100`, `endJokerStoker`, `endCrownCoins`, `end2021HitSlot` | **Inferência:** Endorphina (`end*`) |
| `77` | `141` | `slots: 135`, `blackjack: 2`, `roulette: 1`, `baccarat: 1`, `tableGame: 1`, `poker: 1` | `HBHeySushi`, `HB5LuckyLions`, `HBSojuBomb`, `HBGoldenUnicornDeluxe` | **Inferência:** Habanero (`HB*`) |
| `89` | `123` | `slots: 123` | `QSReno7s`, `QSSakuraFortune`, `QSWildLuchador`, `QSBookofDuat` | **Inferência:** Quickspin (`QS*`) |
| `21` | `105` | `slots: 105` | `TH243CrystalFruitsDeluxe`, `TH243CrystalFruits`, `THRotStormo`, `THMonkey27` | **Inferência:** Tom Horn Gaming (`TH*`) |
| `55` | `95` | `slots: 95` | `PLSolarQueen`, `PLLegendofCleopatraMW`, `PLRoyalJokerHoldandWin` | **Inferência:** Playson (`PL*`) |
| `-10` | `87` | `slots: 81`, `tableGame: 6` | `PLS_XmasAvalanche`, `PLS_LeprechaunsCoins`, `PLS_7andHotFruits`, `PLS_WildCrowns` | **Inferência:** Platipus (`PLS_*`) |
| `-3` | `73` | `slots: 73` | `SWI_ExtraWinXPots`, `SWI_SevenSevenPotsandPearls`, `SWI_WinORama`, `SWI_Takutiki` | **Fato:** prefixo `SWI_*` (marca não confirmada univocamente; hipótese de feed Skywind/Swintt) |
| `74` | `71` | `other: 35`, `slots: 18`, `roulette: 11`, `baccarat: 7` | `BGLotusWealthWondersDeluxe95`, `BGFlashRoulette`, `BGLucky7`, `BGLucky5` | **Inferência:** BetGames / BGames (`BG*`, `provider-id-74`) |
| `63` | `66` | `slots: 66` | `TK_LavaLava94`, `TK_Pyramyth`, `TK_LostCityoftheDjinn94`, `TK_OdinsGamble94` | **Inferência:** Thunderkick (`TK_*`) |
| `-6` | `58` | Não detalhado no top-20 | `EA_ChilliHunter`, `EA_BurningPearl`, `EA_LightningGod`, `EA_WitchsBrew` | **Inferência:** Eurasian Gaming (`EA_*`) |
| `31` | `57` | `slots: 57` | `SuL_All_ArcticBonanza`, `SuL_All_JokersEclipse`, `SuL_All_SugarUp` | **Fato + Inferência:** AllinSpin (`Allinspin casino slot` no DOM) via agregador `SuL_*` |
| `2` | `57` | Não detalhado no top-20 | `ADRandomReels`, `JokerDice`, `ADChestHunter`, `MidnightBlackjack` | **Fato observado:** Air Dice (link `/casino/airdice?providers=2`) |
| `38` | `47` | Não detalhado no top-20 | `AM_LuckyPiggies`, `AM_AllwaysHotFruits`, `AM_LuckyJoker10`, `AM_WildShark` | **Inferência:** Amatic (`AM_*`) |
| `7` | `47` | Não detalhado no top-20 | `GTBookofRaDeluxeROU`, `GTLuckyLadysCharm`, `GT5LineMystery`, `GTCaptainVenture` | **Inferência:** Greentube / Novomatic (`GT*`) |
| `5` | `47` | Não detalhado no top-20 | `FPWildNDice`, `FPFredNfire`, `FPJackwin`, `FPJollycasino` | **Fato:** prefixo `FP*` sem marca correspondente explícita no fragmento de logos |
| `76` | `39` | Não detalhado no top-20 | `SKWWildFive`, `SWMaxChanceandtheSafariSecrets`, `SKWBigBuffalo`, `SWSuperLionnoJP` | **Inferência:** Skywind Group (`SKW*` / `SW*`) |
| `82` | `33` | Não detalhado no top-20 | `RRGUltraBurst`, `RRGuardiansofLuxor3`, `RRMillionZeus`, `RRGrandBison` | **Inferência:** Red Rake Gaming (`RRG*` / `RR*`) |
| `-4` | `21` | Não detalhado no top-20 | `SPL_QueenOfFire`, `SPL_BookOfDemiGodsII`, `SPL_MajesticKing`, `SPL_AztecSpell` | **Inferência:** Spinomenal (`SPL_*`) |
| `-13` | `20` | Não detalhado no top-20 | `FZ_BookofLuxorDouble`, `FZ_WildJokerHot`, `FZ_WildLuckyClover`, `FZ_WildHot40Blow` | **Inferência:** Fazi (`FZ_*`) |
| `37` | `16` | Não detalhado no top-20 | `GARoshteinImmortalityCube`, `GAWolfHunt`, `GAApocalypseQuest`, `GAChiliQuest` | **Inferência:** GameArt (`GA*`) |
| `4` | `9` | Não detalhado no top-20 | `EZUltimateRoulette`, `EZBlackjackUnlimited`, `EZRouletteAutomatic`, `EZBlackJackLobby` | **Inferência:** Ezugi (`EZ*`, `provider-id-4`) |
| `-8` | `4` | Não detalhado no top-20 | `PBStreak`, `PBBoss`, `PBStackem`, `PBHotBets` | **Fato:** prefixo `PB*` sem marca confirmada no HTML público |
| `28` | `3` | Não detalhado no top-20 | `BIALive`, `BIAPreLive`, `BIALiveOverview20` | **Inferência:** Altenar / BIA Sportsbook (`BIA*`) |

---

## 4. Marcas de Vitrine Adicionais (`provider-links.html`)

O fragmento CMS `/cms/content/seo-text/common-seo/provider-links.html` exibe **`48` imagens de marca** (`43` links únicos), incluindo estúdios sem ID numérico dedicado evidente no top de `/api/games/all`:

| Marca / Rota CMS Observada | Texto `alt` / Asset | Hipótese de Distribuição / Estado |
|---|---|---|
| Apollo (`/casino/apollo`) | `apollo` (`Apollo.png`) | Catálogo distribuído via agregador (ex.: iSoftBet/EveryMatrix) ou subconjunto menor |
| Big Time Gaming (`/casino/big-time-gaming`) | `btg` (`btg.svg`) | Distribuído via grupo Evolution (`23`) ou agregador parceiro |
| CT Gaming & CT Interactive (`/casino/casino-technology`) | `ct-gaming`, `ct interactive` | Dois logos compartilhando rota única no CMS |
| Eeze (`/live-casino/eeze`) | `eeze` (`eeze.svg`) | Estúdio Live Casino listado em vitrine SEO (duas ocorrências no fragmento) |
| ELK Studios (`/casino/elk`) | `elik-studios` (`elik-studios.svg`) | Typo observado no `alt` (`elik-studios`); roteamento provável via agregador |
| Leander / RAW Gaming (`/casino/leander`) | `raw-gaming` (`raw-gaming.svg`) | Legado de rota `/casino/leander` apontando para logo `raw-gaming` |
| Pariplay | `pariplay` | Logo exibido no rodapé sem rota dedicada na lista de links |
| Round Circle (`/casino/round-circle`) | `round-circle` | Estúdio/marca vitrine |
| Spearhead / EveryMatrix (`/casino/spearhead`) | `spear-head-every-matrix` | Marca associada ao agregador EveryMatrix |
| Spinthon | `spinthon` | Logo exibido em `alts` sem rota isolada |

---

## 5. Demonstrações Autorizadas, Metadados e Limitações Públicas

1. **Discrepância observada no modo `/demo`:**
   - Em `/api/games/all`, `3.611` jogos têm `hideDemoUrl: false`, `707` têm `true` e `805` têm `null`.
   - No HTML hidratado do lobby (`/en/casino`), o JavaScript cliente reescreve os links dos sliders de vídeo de `/real` para `/demo` (ex.: `https://7bet.lt/en/games/play-n-go-book-of-dead/demo`, `nolimit-city-karen-maneater-low/demo`, `wazdan-fortune-reels/demo`, `play-n-go-reactoonz/demo`).
   - **Porém**, a navegação anônima direta para `https://7bet.lt/en/games/play-n-go-book-of-dead/demo` retornou `HTTP 200` com `canvases: 0`, zero `<iframe>` de provedor e corpo textual vazio (`textExcerpt: ""`), enquanto `/api/player*` devolveu `{error, errorCode}`. Isso indica bloqueio prático de inicialização do RGS sem sessão/validação de idade/identidade exigida pela regulamentação da Lituânia (LPT, `21+`).
2. **Inconsistência de escala em `rtp`:** enquanto fornecedores como Wazdan registram `0.9615` (`[0..1]`), outros registros atingem `99.67` (`[0..100]`). Qualquer consumo analítico desse catálogo exige normalização explícita para *basis points* inteiros.
3. **Ausência de especificações técnicas de RGS no navegador:** o catálogo público expõe apenas metadados de vitrine (nome amigável, categorias, `rtp`, limites `maxCashBetLimit` / `maxPromoBetLimit`, `turnoverMultiplier`, `ratio`, bloqueio por país e flags de UI). Protocolos de launch, assinatura HMAC e payloads de aposta ficam estritamente server-to-server.
