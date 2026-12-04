# Referências OSS Clean-Room — Missão 05A.1 (`consumer-lab`)

> **Escopo:** Síntese clean-room derivada exclusivamente dos clones, pacotes e binários presentes no host local (zero cópia de código proprietário, zero instalação adicional de dependências).

---

## 1. Inventário Verificado no Ambiente Local

| Referência | Versão Verificada | Licença | Status Local | Arquivos / Símbolos Inspecionados | Uso e Decisão de Dependência |
| --- | --- | --- | --- | --- | --- |
| `ajv-validator/ajv` | `8.20.0` | `MIT` | `DISPONÍVEL` (`/home/curto-circuito/Documentos/DEV/core-zero/node_modules/.pnpm/ajv@8.20.0`) | `dist/2020.js` (`Ajv2020`), `dist/core.d.ts` (`addSchema`, `compile`, `validate`, `strict: true`) | **Adotado como peerDependency** para validação estrutural Draft 2020-12 strict na Camada A. |
| `colinhacks/zod` | `4.6.7` / `3.25.76` | `MIT` | `DISPONÍVEL` (`/home/curto-circuito/Documentos/DEV/core-zero/node_modules/.pnpm/zod@4.6.7`) | `v4/classic/schemas.d.ts` (`ZodType.safeParse`, `check`, `toJSONSchema`) | **Não adicionado:** AJV `2020.js` já valida diretamente os JSON Schemas congelados sem duplicar definição de schema. |
| `statelyai/xstate` | — | `MIT` | `UNAVAILABLE` (ausente em clones/store) | — | **Não adicionado:** statechart finito determinístico modelado via tabela fechada `ALLOWED_TRANSITIONS` no `PresentationStateController`. |
| `fast-check` | — | `MIT` | `UNAVAILABLE` (ausente em clones/store) | — | **Não adicionado:** harness clean-room determinístico (`pbt-harness.ts`) com seed fixa apenas em `tests/`. |
| `pixijs/pixijs` | `8.23.0` (`5e6694b9b23b`) | `MIT` | `DISPONÍVEL` (`core-zero-research/upstream/frontend/pixijs`) | `src/app/Application.ts` (`init`, `destroy`), `src/ticker/Ticker.ts` (`add`, `remove`, `stop`, `destroy`), `src/rendering/renderers/shared/GCSystem.ts` (`run`, `destroy`) | **Padrão de contrato:** lifecycle explícito `mount -> ops -> dispose()` idempotente e simulação de `webglcontextlost` em `PixiAdapter`. |
| `microsoft/playwright` | `1.59.1` | `Apache-2.0` | `DISPONÍVEL` (`/home/curto-circuito/Documentos/DEV/chat.trynux/node_modules/.pnpm/playwright-core@1.59.1`) | `lib/client/clock.js` (`Clock.install`, `pauseAt`, `resume`, `runFor`, `fastForward`), `lib/client/disposable.js` (`DisposableObject`, `disposeAll`) | **Padrão de teste:** `ControlledClock` determinístico e contagem de timers/recursos descartados sem timers órfãos. |
| `semgrep/semgrep` | `1.188.0` | `LGPL-2.1` | `DISPONÍVEL` (`uvx --offline --from semgrep`) | `.semgrep/t02-security-rules.yml` e clone local `core-zero-research/upstream/security/semgrep` | Scanner SAST local offline para Go/Python/JS/TS. |
| `github/codeql` | CLI ausente | `MIT` (repo) | `UNAVAILABLE` (CLI ausente; repo em `upstream/security/codeql`) | `upstream/security/codeql/LICENSE` | Declarar explicitamente `CodeQL = UNAVAILABLE` sem fabricar métricas. |

---

## 2. Aplicação Direta por Requisito (Seção 4)

1. **Validação de eventos não confiáveis (`parseRawEventBookJSON` + `Ajv2020` + Camada B):**
   - Scanner léxico RFC 8259 antes do `JSON.parse` bloqueia chaves duplicadas, `__proto__`/`constructor`/`prototype`, segredos, `null`, floats e inteiros fora de `[0, 9007199254740991]` via `BigInt` sobre o token bruto.
2. **Máquina de estados (`PresentationStateController`):**
   - Estados internos (`IDLE`, `VALIDATING`, `PREPARING`, `PLAYING`, `REVEALING`, `COMPLETED`, `PAUSED`, `INTERRUPTED`, `CANCELLED`, `ERROR`) governados por tabela explícita de transições, sem novos estados de contrato.
3. **Sequenciamento assíncrono, cancelamento e replay (`VisualOpDispatcher` + `PresentationConsumer`):**
   - Execução sequencial estrita (`seq = 0..5`) com `runGeneration++` contra corridas de troca rápida entre modelos, cancelamento pré/pós-revelação alinhado a `playback.cancellation_policy` e replay somente-leitura sobre envelope congelado.
4. **Compatibilidade Go / TypeScript e limpeza gráfica:**
   - Paridade 1:1 com `internal/projector` (`MAX_JS_SAFE_INT`, `BigInt` payout, racionais irredutíveis, `DEFAULT_SLOT_STRIP`, `RouletteColor`) e rastreamento de `activeTimers`, `activeListeners`, `activeTextures` e `activeTickers` zerados no `dispose()`.
