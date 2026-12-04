# Contrato de Adaptadores e Especificação das 6 `VisualOp`s (Missão 05A.1)

> **Fontes:** [`consumer-lab/src/adapters.ts`](../../consumer-lab/src/adapters.ts), [`consumer-lab/src/dispatcher.ts`](../../consumer-lab/src/dispatcher.ts), [`consumer-lab/src/state-machine.ts`](../../consumer-lab/src/state-machine.ts).

---

## 1. Interfaces e Responsabilidades entre Terminais

| Interface | Implementador | Papel |
| --- | --- | --- |
| `RendererAdapter` | T3 / T4 | Ciclo base (`supports`, `mount`, 6 handlers `OpDispatchTarget`, `onCancel`, `onInterrupt`, `dispose`, `getResourceUsage`, `getSnapshot`). |
| `SVGAdapter` / `DOMAdapter` | T3 / T4 | Renderização acessível não-WebGL (`svg_dom`), `renderSvgMarkup()`, `renderAccessibleAnnouncement()`, fallback obrigatório quando `renderer_kind === "pixi_webgl"`. |
| `PixiAdapter` | T4 | Palco WebGL (`pixi_webgl`), detecção de `webglContextLost`, descarte completo de texturas/tickers em `dispose()` espelhando `Application.destroy` / `GCSystem`. |

## 2. Estados Internos do Consumidor (Não Alteram o Contrato V1)

`IDLE`, `VALIDATING`, `PREPARING`, `PLAYING`, `REVEALING`, `COMPLETED`, `PAUSED`, `INTERRUPTED`, `CANCELLED`, `ERROR` (tabela fechada `ALLOWED_TRANSITIONS`).

## 3. Contrato Completo das 6 Operações Visuais Canônicas (Seção 8)

O `VisualOpDispatcher` consome **exclusivamente** as 6 operações abaixo, em `seq = 0..5`:

| Op (`seq`) | 1. Entrada / 2. Campos Obrigatórios | 3. Precondição | 4. Comportamento Esperado | 5. Ant. -> 6. Post. | 7. Tratamento de Erro | 8. Reduced Motion | 9. Fallback SVG/DOM |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `stage_prepare` (`0`) | `seq`, `kind`, `bet_params` (`mode`/`choice`/`target`/`number`), `initial_phase: "IDLE"` | `EventBook` aprovado nas Camadas A+B; adapter montado. | Limpa cena, configura palco com parâmetros selecionados sem sortear nada. | `VALIDATING` -> `PREPARING` | Em falha pré-revelação, aciona `fallbackAdapter`; sem fallback -> `ERROR`. | Idêntico; evita transições de entrada longas. | Renderiza grade/seletor estático em SVG/DOM. |
| `motion_start` (`1`) | `seq`, `kind`, `animation_key`, `target_duration_ms` (`1..5000`), `skippable: true`, `reduced_motion_action` | `stage_prepare` concluída; `target_duration_ms <= max_duration_ms`. | Inicia animação neutra (`coin_flip_spin`, `dice_tumble_d6`, `roulette_wheel_spin`, `slots_3x1_reel_spin`) aguardando relógio pausável. | `PREPARING` -> `PLAYING` | Em `webglcontextlost`/erro de op pré-reveal, troca para `SVGAdapter`; se `cancel()`/`interrupt()`, encerra timer. | `skip` -> `0 ms`; `instant_fade` -> `<= 1 ms`. Nunca altera resultado. | Animação CSS simples respeitando `prefers-reduced-motion` ou estado estático. |
| `reveal_result` (`2`) | `seq`, `kind`, `scene_profile`, `payload` (4 variantes fechadas), `accessible_text` | `motion_start` concluído (ou reduzido); não cancelado pré-reveal. | Exibe face/casa/símbolos exatos do payload e anuncia `accessible_text` via `aria-live="polite"`. | `PLAYING` -> `REVEALING` | Pós-revelação: falha/cancelamento preserva `authoritative_summary` e faz snap final. | Salta direto ao estado revelado com anúncio `aria-live`. | Atualiza texto e atributos SVG/DOM + região `aria-live`. |
| `highlight_outcome` (`3`) | `seq`, `kind`, `won`, `rule_id`, `multiplier_num`, `multiplier_den`, `targets` | `reveal_result` executado; campos coerentes com `authoritative_summary`. | Destaca visualmente `targets[]` com cor + rótulo textual (`color_only_meaning_avoided`). | `REVEALING` -> `REVEALING` | Erro gráfico nunca altera `won` nem multiplicador; fallback registra resumo. | Contorno estático sem piscar. | Classe SVG/CSS com alto contraste Esmeralda Clássica. |
| `payout_banner` (`4`) | `seq`, `kind`, `stake_minor`, `payout_minor`, `multiplier_rational`, `tier` | `highlight_outcome` concluído; `BigInt` validado em `FCRED`. | Exibe `PayoutBannerViewModel` educacional neutro (`noNearMissEnforced: true`, `noAutoplayEnforced: true`). | `REVEALING` -> `REVEALING` | Em erro de banner, mantém `authoritativeSummary` acessível no estado do consumidor. | Aparece sem slide/bounce (`opacity` instantânea). | Cartão DOM acessível com valores em `FCRED` e razão irredutível. |
| `round_complete` (`5`) | `seq`, `kind`, `authoritative_hash`, `final_state`, `can_reset_idle` | 5 ops anteriores executadas sem salto de `seq`. | Vincula `outcome_integrity_hash`, para tickers e habilita retorno limpo a `IDLE`. | `REVEALING` -> `COMPLETED` | Se `final_state` terminal for cancelado/interrompido antes, snap mantém resultado. | Conclusão imediata com foco/leitor de tela estável. | Estado final textual + botão `resetToIdle()` (`>= 44x44px`). |
