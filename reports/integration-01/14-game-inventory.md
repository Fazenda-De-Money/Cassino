# 14 — Inventário e classificação de jogos

22 títulos testados: abrir a partir do catálogo → HTTP → retorno canônico para `/catalog` → erros de página e 5xx. Evidência: `evidence/game-inventory-runtime.json`.

| Título | Rota | Tipo | HTTP | Retorno | Classificação |
|---|---|---|---|---|---|
| Aviador Esmeralda | /jogos/aviador-esmeralda | JOGO_INTEGRADO | 200 | ✅ | AUTHORIZED_DEMO_OK |
| Plinko | /jogos/arcade/plinko | JOGO_INTEGRADO | 200 | ✅ | BLOCKED_EXTERNAL_BUNDLE_LICENSE |
| Lines | /jogos/arcade/lines | JOGO_INTEGRADO | 200 | ✅ | BLOCKED_EXTERNAL_BUNDLE_LICENSE |
| Ways | /jogos/arcade/ways | JOGO_INTEGRADO | 200 | ✅ | BLOCKED_EXTERNAL_BUNDLE_LICENSE |
| Cluster | /jogos/arcade/cluster | JOGO_INTEGRADO | 200 | ✅ | BLOCKED_EXTERNAL_BUNDLE_LICENSE |
| Scatter Pays | /jogos/arcade/scatter | JOGO_INTEGRADO | 200 | ✅ | BLOCKED_EXTERNAL_BUNDLE_LICENSE |
| Parol Nights | /jogos/arcade/parol-nights | JOGO_INTEGRADO | 200 | ✅ | BLOCKED_EXTERNAL_BUNDLE_LICENSE |
| Touro Obsidiana | /demos/obsidian-bull | DEMO_ISOLADA | 200 | ✅ | AUTHORIZED_DEMO_OK |
| Guardião Lynx | /demos/guardian-lynx | DEMO_ISOLADA | 200 | ✅ | AUTHORIZED_DEMO_OK |
| Lebre de Jade | /demos/jade-hare | DEMO_ISOLADA | 200 | ✅ | AUTHORIZED_DEMO_OK |
| Coelho Lunar 3-4-3 | /demos/lunar-rabbit | DEMO_ISOLADA | 200 | ✅ | AUTHORIZED_DEMO_OK |
| Tigre Imperial 3×3 | /demos/imperial-tiger | DEMO_ISOLADA | 200 | ✅ | AUTHORIZED_DEMO_OK |
| Mines Esmeralda | /demos/mines | DEMO_ISOLADA | 200 | ✅ | AUTHORIZED_DEMO_OK |
| Roda Esmeralda | /demos/wheel | DEMO_ISOLADA | 200 | ✅ | AUTHORIZED_DEMO_OK |
| Trajetória Crash | /demos/crash | DEMO_ISOLADA | 200 | ✅ | QUARANTINED_VISIBLE_NO_PLAY |
| Anel Jackpot | /demos/jackpot | DEMO_ISOLADA | 200 | ✅ | AUTHORIZED_DEMO_OK |
| Roleta Europeia | /simulation/roulette_eu | SIMULACAO_ENGINE | 200 | ✅ | AUTHORIZED_DEMO_OK |
| Cilindros 3×1 | /simulation/slots_3x1 | SIMULACAO_ENGINE | 200 | ✅ | AUTHORIZED_DEMO_OK |
| Dado D6 | /simulation/dice | SIMULACAO_ENGINE | 200 | ✅ | AUTHORIZED_DEMO_OK |
| Cara ou Coroa | /simulation/coinflip | SIMULACAO_ENGINE | 200 | ✅ | AUTHORIZED_DEMO_OK |
| Pirâmide Plinko | /simulation/plinko | SIMULACAO_ENGINE | 200 | ✅ | AUTHORIZED_DEMO_OK |
| Multiplicador Alvo | /simulation/limbo | SIMULACAO_ENGINE | 200 | ✅ | AUTHORIZED_DEMO_OK |

## Quarentena / bloqueio
| Módulo | Estado |
|---|---|
| PG Soft (10 títulos) | Indisponível, sem iframe; /api/pg/launch=410; services/pgsoft-h5 removido |
| Arcade Crash | crash_start/crash_settle=410; sem botão de jogar |
| /design-lab | 404 em produção (b0feef0c) |
| /admin e /api/admin/risk no Player | 404 |

- Aviador: `/api/aviador/state` responde 200 autenticado, e POST sem CSRF dá 403. As rodadas não foram executadas.
- Arcade: o bundle é gerado no Docker clonando 3 repositórios de terceiros (`apps/player/scripts/build-arcade-games.mjs`). O script **não** foi executado (licença não validada) → INT-MED-05.
