# Checklist de Integração para Terminais 3 e 4 (Missão 05A.1)

> **Uso:** validação objetiva antes de conectar os palcos finais do Terminal 4 e o shell Esmeralda Clássica do Terminal 3 ao contrato `EventBook v1`.

---

## 1. Contratos Congelados e Separação Matemática

- [ ] Nenhum arquivo de [`contracts/event-book-v1.schema.json`](../../contracts/event-book-v1.schema.json), [`visual-op-v1.schema.json`](../../contracts/visual-op-v1.schema.json) ou [`contracts/presentation-fixtures/`](../../contracts/presentation-fixtures/) foi alterado.
- [ ] Frontend valida cada envelope com Camada A (`Ajv2020` `strict: true`) e Camada B (`validateEventBookSemantics`) antes de iniciar apresentação.
- [ ] Zero `Math.random`, `crypto.getRandomValues` ou cálculo de resultado/saldo no código do consumidor.
- [ ] Valores monetários sempre em `FCRED` inteiros (minor units via `BigInt` / `formatFcredMinor`); zero `BRL`, `USD`, `EUR` ou `PTS`.

## 2. Acessibilidade, UX Neutra e Fallback Gráfico

- [ ] `min_touch_target_px >= 44` aplicado em todos os controles interativos mobile/desktop (T4).
- [ ] `reveal_result.accessible_text` anunciado via região `aria-live="polite"` (`aria_live_announcement: true`).
- [ ] `color_only_meaning_avoided: true` e `audio_required: false` respeitados.
- [ ] `(prefers-reduced-motion: reduce)` aciona `reducedMotion: true` (`0 ms` em `skip` / `<= 1 ms` em `instant_fade`).
- [ ] `payout_banner` renderizado como resumo educacional neutro (sem near-miss, autoplay ou suspense artificial).
- [ ] Quando `renderer_kind === "pixi_webgl"`, um `SVGAdapter`/`DOMAdapter` está registrado em `fallbackAdapter` para `webglcontextlost`.

## 3. Ciclo de Vida, Recursos e Estúdio Read-Only

- [ ] Troca de rota ou desmontagem chama `await consumer.unmount()`, garantindo `activeTimers === 0`, `activeStateListeners === 0`, `activeTextures === 0`, `activeTickers === 0`.
- [ ] Replay aciona `consumer.replay()` somente quando `book.playback.replayable === true` sem nova rodada.
- [ ] Painel de Verificação/Estúdio usa `evaluateVerificationEvidence()` diferenciando `VERIFIED`, `PARTIAL`, `INCOMPATIBLE` e `UNAVAILABLE` sem exibir selo verificado quando faltar evidência.
- [ ] Disclaimers `HASH_INTEGRITY_DISCLAIMER` e `STATISTICAL_CONVERGENCE_DISCLAIMER` visíveis na UI do Estúdio/Verificação; zero segredos ou seeds não rotacionadas expostas.
