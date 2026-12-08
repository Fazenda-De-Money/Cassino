# Auditoria de Licenças e Proveniência — Missão 07C

Avaliação baseada exclusivamente na leitura real de arquivos `LICENSE*`, `LICENCE*`, `COPYING*` e `NOTICE*` nos 35 clones locais em `/home/curto-circuito/Documentos/DEV/core-zero-research/upstream/`.

## Regras Aplicadas

1. Nenhum código de terceiros é copiado diretamente sem licença compatível e registro de proveniência.
2. Repositórios sob **AGPL-3.0**, **FPUL (Free Personal Use License)** ou **sem arquivo de licença** (`All rights reserved` por padrão) são restritos a estudo conceitual e implementação *clean-room* própria.
3. Projetos com `NOTICE` sob `Apache-2.0` (`virtual-casino-simulator`, `hyperswitch`) exigem preservação do `NOTICE` caso algum código fosse derivado; para o `CORE_ZERO`, adotamos exclusivamente reimplementação própria baseada nos padrões.

| Grupo | Repositório | Arquivo de Licença / NOTICE | Classificação Real Lida | Regra de Uso no CORE_ZERO |
|---|---|---|---|---|
| A | `blurifycom/openora` | `LICENSE`, `LICENSE-COMMERCIAL.md` + `NOTICE` | Dual: AGPL-3.0 OR Commercial | PROIBIDO COPIAR (AGPL-3.0 exige abertura ou licença comercial; apenas estudo) |
| A | `vfairgames/vfair-games` | `LICENSE` | Apache-2.0 | Sim (manter LICENSE, NOTICE e marcação de alterações) |
| A | `open-rgs/open-rgs` | `LICENSE` | MIT | Sim (manter copyright + aviso MIT) |
| A | `Stake-Dev-Tool/stake-dev-tool` | `LICENSE` | MIT | Sim (manter copyright + aviso MIT) |
| A | `andreivorobiev/virtual-casino-simulator` | `LICENSE` + `NOTICE` | Apache-2.0 | Sim (manter LICENSE, NOTICE e marcação de alterações) |
| A | `csimms3/steak` | Nenhum arquivo na raiz | NO_LICENSE (All Rights Reserved default) | PROIBIDO COPIAR (sem arquivo LICENSE na raiz; observação conceitual apenas) |
| A | `wannabexaker/The_Eye_in_the_Sky` | `LICENSE` | Free Personal Use License (FPUL) | APENAS ESTUDO CONCEITUAL (uso pessoal não comercial; proibido copiar) |
| A | `Paidguy/casino` | `LICENSE` | MIT | Sim (manter copyright + aviso MIT) |
| A | `dotcodotadit/casino-project` | Nenhum arquivo na raiz | NO_LICENSE (All Rights Reserved default) | PROIBIDO COPIAR (sem arquivo LICENSE na raiz; observação conceitual apenas) |
| A | `nekzabirov/awesome-igaming` | `license` | CC0-1.0 Universal | Lista curada de links (domínio público CC0) |
| B | `blnkfinance/blnk` | `LICENSE.md` | Apache-2.0 | Sim (manter LICENSE, NOTICE e marcação de alterações) |
| B | `formancehq/ledger` | `LICENSE` | MIT | Sim (manter copyright + aviso MIT) |
| B | `mkmbhs/ledger` | `LICENSE` | MIT | Sim (manter copyright + aviso MIT) |
| B | `shaikn6/ledger-service` | `LICENSE` | MIT | Sim (manter copyright + aviso MIT) |
| B | `tigerbeetle/tigerbeetle` | `LICENSE` | Apache-2.0 | Sim (manter LICENSE, NOTICE e marcação de alterações) |
| C | `engineio/math-sdk` | `LICENSE` | MIT | Sim (manter copyright + aviso MIT) |
| C | `heroiclabs/nakama` | `LICENSE` | Apache-2.0 | Sim (manter LICENSE, NOTICE e marcação de alterações) |
| C | `boardgameio/boardgame.io` | `LICENSE` | MIT | Sim (manter copyright + aviso MIT) |
| C | `temporalio/sdk-go` | `LICENSE` | MIT | Sim (manter copyright + aviso MIT) |
| D | `Kiranism/next-shadcn-dashboard-starter` | `LICENSE` | MIT | Sim (manter copyright + aviso MIT) |
| D | `refinedev/refine` | `LICENSE` | MIT | Sim (manter copyright + aviso MIT) |
| D | `phaserjs/phaser` | `LICENSE.md` | MIT | Sim (manter copyright + aviso MIT) |
| D | `pixijs/pixijs` | `LICENSE` | MIT | Sim (manter copyright + aviso MIT) |
| D | `ory/kratos` | `LICENSE` | Apache-2.0 | Sim (manter LICENSE, NOTICE e marcação de alterações) |
| D | `openfga/openfga` | `LICENSE` | Apache-2.0 | Sim (manter LICENSE, NOTICE e marcação de alterações) |
| E | `juspay/hyperswitch` | `LICENSE` + `NOTICE` | Apache-2.0 | Sim (manter LICENSE, NOTICE e marcação de alterações) |
| E | `svix/svix-webhooks` | `LICENSE` | MIT | Sim (manter copyright + aviso MIT) |
| E | `Hurdadd/openpay-platform` | `LICENSE` | MIT | Sim (manter copyright + aviso MIT) |
| E | `aszender/Payflow` | Nenhum arquivo na raiz | NO_LICENSE (All Rights Reserved default) | PROIBIDO COPIAR (sem arquivo LICENSE na raiz; observação conceitual apenas) |
| E | `ivanesterenkko/async-payment-processor` | Nenhum arquivo na raiz | NO_LICENSE (All Rights Reserved default) | PROIBIDO COPIAR (sem arquivo LICENSE na raiz; observação conceitual apenas) |
| F | `Shopify/toxiproxy` | `LICENSE` | MIT | Sim (manter copyright + aviso MIT) |
| F | `microsoft/restler-fuzzer` | `LICENSE` | MIT | Sim (manter copyright + aviso MIT) |
| F | `schemathesis/schemathesis` | `LICENSE` | MIT | Sim (manter copyright + aviso MIT) |
| F | `semgrep/semgrep` | `LICENSE` | LGPL (Weak Copyleft) | Uso apenas como ferramenta CLI externa (`semgrep`); sem linkagem estática |
| F | `github/codeql` | `LICENSE` | MIT | Sim (manter copyright + aviso MIT) |
| F | `grafana/k6` | `LICENSE.md` | AGPL-3.0 (Strong Copyleft) | PROIBIDO copiar/incorporar no CORE_ZERO (`openora` dual AGPL/comercial; `k6` uso exclusivo como CLI externa de teste) |

## Resumo por Faixa de Licença (35 Repositórios Únicos)

- **Permissivas (`MIT`, `Apache-2.0`, `CC0-1.0`)**: 27 repositórios.
- **Copyleft / CLI (`LGPL-2.1`, `AGPL-3.0`)**: 3 repositórios (`semgrep`, `openora`, `k6`).
- **Personal Use (`FPUL`)**: 1 repositório (`wannabexaker/The_Eye_in_the_Sky`).
- **Sem licença explícita na raiz**: 4 repositórios (`csimms3/steak`, `dotcodotadit/casino-project`, `aszender/Payflow`, `ivanesterenkko/async-payment-processor`).
