# Referências Clean-Room de Projetos OSS — Missão 05A (`EventBook` Projector)

> **Escopo:** Síntese clean-room derivada exclusivamente dos 7 clones locais inspecionados em `/home/curto-circuito/Documentos/DEV/core-zero-research/upstream/`, respeitando integralmente suas licenças (`MIT` e `Apache-2.0`) e sem cópia de código proprietário.

---

## 1. Mapeamento de Fontes, Arquivos, Funções e Licenças

| Projeto Local | Commit (`HEAD`) | Licença | Arquivos e Funções Inspecionados | Padrão Aplicado no `internal/projector` |
|---|---|---|---|---|
| `platforms/open-rgs` | `7e932ffd35ec` | `MIT` | `packages/contract/src/ops.ts` (`BaseOp`, `isCanonicalOp`, `canonicalOps`, `opsTotal`); `packages/client/src/universal.ts` (`Step`, `RoundResult`) | Ops visuais não executam liquidação; `opsTotal == settled` vira invariante semântica de auditoria e replay (`ValidateEventBook`). |
| `game-engine/math-sdk` | `141b4e89065a` | `MIT` | `src/state/books.py` (`Book`, `_clone`, `add_event`, `to_json`); `src/events/event_constants.py` | Envelope `EventBook` com cópia defensiva na entrada (`SyntheticOutcome.Clone`) e array sequencial imutável de eventos visuais. |
| `game-engine/boardgame.io` | `47adef2b46e3` | `MIT` | `src/core/player-view.ts` (`PlayerView.STRIP_SECRETS`); `src/client/client.ts` (`deltalog`, `_stateID`) | Sequenciamento monotônico (`seq = 0..N-1`), replay deduplicado pós-interrupção e allowlist positiva estrita (sem segredos/fiat). |
| `frontend/pixijs` | `5e6694b9b23b` | `MIT` | `src/app/Application.ts` (`Application.destroy`); `src/assets/Assets.ts`; `src/rendering/renderers/shared/GCSystem.ts`; `src/accessibility/AccessibilitySystem.ts` | Metadados explícitos de `asset_bundle_id`, fallback obrigatório `pixi_webgl -> svg_dom` e flags `aria_live_announcement` / `min_touch_target_px`. |
| `frontend/phaser` | `4fe048f027f7` | `MIT` | `src/core/TimeStep.js` (`minFps`, `targetFps`); `src/scale/ScaleManager.js` | Seleção fechada de `max_fps_options: [30, 60]` e políticas `snap_to_authoritative_final` / `abort_if_pre_reveal_else_snap_final` sem alterar o resultado. |
| `platforms/virtual-casino-simulator` | `7c2337706c5f` | `Apache-2.0` | `casino/core/request_player.py` (`PROTECTED_GAME_FIELDS`, `sanitize_game_intent`); `contracts/schemas/history-event.schema.json` | Fronteira fail-closed contra injeção de campos/operações desconhecidas (`DisallowUnknownFields` + scanner de segredos) e validação Draft 2020-12. |
| `platforms/vfair-games` | `ccdb1b2f8bbf` | `Apache-2.0` | `libs/game-contracts/src/game-events.ts` (`GAME_ROUND_SETTLED_EVENT`, `GameRoundSettledEvent`) | Separação explícita entre resumo autoritativo e shell visual. **Anti-padrão rejeitado:** não usar strings/floats monetários; manter `int64` (`FCRED` minor units) com limite `Number.MAX_SAFE_INTEGER`. |

---

## 2. Mapeamento por Objetivo da Missão 05A

1. **Projeção determinística de resultados (`SyntheticOutcome -> EventBook -> VisualOp[]`):**
   Inspirada em `Book` (`math-sdk`) e `PlayerView` (`boardgame.io`): entrada clonada em memória, zero dependência de relógio (`time`), I/O (`os`/`net`) ou gerador aleatório (`rng`/`math/rand`).
2. **Sequenciamento de eventos visuais:**
   Inspirado em `playBookEvents()` (`math-sdk`) e `BaseOp` (`open-rgs`): exatamente 6 operações canônicas ordenadas (`stage_prepare`, `motion_start`, `reveal_result`, `highlight_outcome`, `payout_banner`, `round_complete`) com `seq` contíguo (`0..5`).
3. **Separação matemática vs apresentação:**
   O projetor recebe o `SyntheticOutcome` já resolvido e valida coerência contra as tabelas públicas dos 4 modelos (`coinflip`, `dice`, `roulette_eu`, `slots_3x1`) sem alterar probabilidades nem valores.
4. **Replay, interrupção e recuperação:**
   Políticas declarativas no bloco `playback` (`snap_to_authoritative_final`, `abort_if_pre_reveal_else_snap_final`, `idempotent_replay_readonly`) espelhadas em `round_complete.final_state` (`COMPLETED_DISPLAY`, `CANCELLED_BEFORE_REVEAL`, `INTERRUPTED_FINALIZED`).
5. **Compatibilidade entre linguagens & validação JSON (Camada A + Camada B):**
   - **Camada A (Sintática):** JSON Schema Draft 2020-12 (`jsonschema` + `AJV 8 strict`), limites `<= 9007199254740991` (`Number.MAX_SAFE_INTEGER`) e compatibilidade `BigInt` no frontend.
   - **Camada B (Semântica):** decoder estrito contra chaves duplicadas/campos extras/ops desconhecidas/floats + verificação de `gcd(num, den) == 1`, `payout_minor` exato, tetos por modelo do catálogo T1 (`100_000` / `50_000`), `defaultSlotStrip` e `RouletteColor`.

---

## 3. Proveniência e Conformidade de Licenças

- **Nenhuma linha de código** dos 7 repositórios upstream foi copiada para o `core-zero-t02-game-engine`.
- Todos os padrões aproveitados provêm de projetos sob licenças permissivas verificadas nos arquivos `LICENSE` locais (`MIT` em `open-rgs`, `math-sdk`, `boardgame.io`, `pixijs`, `phaser`; `Apache-2.0` em `virtual-casino-simulator`, `vfair-games`).
