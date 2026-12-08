# Análise de Priorização dos Contratos do `CORE_ZERO` (`02A`)

> **Escopo:** Reavalia os `5` contratos propostos em [07-core-zero-architecture-gap.md](./07-core-zero-architecture-gap.md) e fundamenta por que apenas **`game-catalog-v1.md`** deve ser especificado nesta fase `02A`, mantendo os demais `4` contratos adiados (*deferred*).

---

## 1. Grafo de Dependências Entre os 5 Contratos

```mermaid
flowchart LR
    C1["1. game-catalog-v1.md<br/>[ESPECIFICADO EM 02A]"] --> C2["2. game-launch-session-v1.md<br/>[DEFERRED]"]
    C1 --> C4["4. game-event-book-v1.md<br/>[DEFERRED]"]
    C2 --> C3["3. rgs-round-lifecycle-v1.md<br/>[DEFERRED]"]
    C3 --> C4
    C3 --> C5["5. t1-t2-reconciliation-v1.md<br/>[DEFERRED]"]
```

`DIRECTLY_OBSERVED` no T2 (`core-zero-t02-game-engine/internal/mathsdk/contract.go` e `internal/model/versioning.go`) e no T3 (`apps/player/src/app/catalog/page.tsx`): hoje tanto o catálogo quanto a UI misturam metadados matemáticos imutáveis (`spec_digest`), `RenderHints` de apresentação, status de disponibilidade do engine (`LIVE_GAME_ENGINE` vs `UNAVAILABLE`) e métricas estatísticas em `float64` nus.

---

## 2. Matriz Comparativa de Prioridade

| Contrato Proposto | Dependências a Montante | Impacto no Desacoplamento T2 <-> T3 | Risco Numérico / Semântico Mitigado | Toca Financial Core (`T1`)? | Decisão na Fase `02A` |
|---|---|---|---|---|---|
| **1. `game-catalog-v1.md`** | **Nenhuma** (nó raiz) | **Alto:** separa `math_version`/`spec_digest` de `presentation_version`, `availability`, gráficos e a11y | **Crítico:** elimina floats sem unidade (`0.6495` vs `99.67` da 7bet; `float64` do T2) | **Não** (apenas referência `currency: "FCRED"`, `minor_units`) | **ESPECIFICAR AGORA** |
| **2. `game-launch-session-v1.md`** | Depende de `model_id`, `math_version`, `availability` e modos definidos no catálogo | Médio (handoff de token curto PAM -> Engine) | Médio (escopo `DEMO` vs `FCRED`) | Indireto (escopo de carteira/sessão) | **DEFERRED** (aguarda `C1`) |
| **3. `rgs-round-lifecycle-v1.md`** | Depende de `C1` (modos/limites) e `C2` (sessão persistida) | Alto (WS/HTTP + `open/step/close`) | Alto (sagas e `autocloseRequested`) | **Sim** (reservas/capturas no T1) | **DEFERRED** (aguarda `C1`+`C2`) |
| **4. `game-event-book-v1.md`** | Depende de `C1` (`presentation_version`, `graphics_metadata`) e `C3` (fluxo de rodada) | Muito alto (eventos declarativos para `PixiJS`) | Médio (consistência visual vs payout) | Não | **DEFERRED** (aguarda `C1`+`C3`) |
| **5. `t1-t2-reconciliation-v1.md`** | Depende de `C3` (estados oficiais de rodada) | Baixo (backend T1 <-> T2) | Crítico (reservas órfãs pós-TTL) | **Sim** (Outbox/Expiração no T1) | **DEFERRED** (aguarda `C3`) |

---

## 3. Justificativa Técnica da Escolha Exclusiva de `game-catalog-v1.md`

1. **Estabilização da fonte de identidade e versionamento (`OPEN_SOURCE_REFERENCE` + `DIRECTLY_OBSERVED`):** `Registry.GetPinned` no T2 trava replay e auditoria pelo par `(model_id, model_version, spec_digest)`. Sem desacoplar `presentation_version`, `availability`, texto editorial e `accessibility` fora do `spec_digest`, qualquer ajuste visual ou de texto no T3 forçaria quebra falsa de identidade matemática.
2. **Erradicação precoce de ambiguidade estatística (`DIRECTLY_OBSERVED`):** padronizar `*_rational` + `*_ppm`/`*_bps`/`*_e6` agora garante que os futuros contratos (`game-launch-session-v1`, `rgs-round-lifecycle-v1` e `game-event-book-v1`) já nasçam sem herdar floats nus.
3. **Zero risco ao Financial Core (`T1` intacto):** especificar o catálogo independe de alterações em tabelas, migrations, endpoints ou regras de saldo do T1.
4. **Habilitação direta da UI educacional e acessibilidade (`T3`):** dá base formal ao `/catalog` e `/simulation` para expor distribuição declarada, requisitos mínimos de acessibilidade e *fallback* SVG sem acoplar o cliente ao código Go do T2.

---

## 4. Corte Explícito de Escopo

- **Incluído em `02A`:** apenas o contrato conceitual [game-catalog-v1.md](./contracts/game-catalog-v1.md) para os `4` modelos existentes (`dice`, `coinflip`, `roulette_eu`, `slots_3x1`).
- **Excluído de `02A`:** implementação de rotas HTTP, alteração em `core-zero-financial-core`, importação de catálogo comercial, integração com provedores reais e especificação detalhada de `game-launch-session-v1.md`, `rgs-round-lifecycle-v1.md`, `game-event-book-v1.md` e `t1-t2-reconciliation-v1.md`.
