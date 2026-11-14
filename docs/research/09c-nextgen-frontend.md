# Pesquisa Técnica — CORE_ZERO Mission 09C (Player Frontend NextGen)

**Worktree:** `/home/curto-circuito/Documentos/DEV/core-zero-t03-backoffice`

**Escopo:** Terminal 3 — Player Frontend (`127.0.0.1:3002`), integração com Game Engine (`127.0.0.1:8081`), Simulation Report Service (`127.0.0.1:8181`), PAM (`127.0.0.1:3000`) e Financial Core (`127.0.0.1:8080`).

**Regime:** `LOCAL_ONLY = TRUE`, `REAL_MONEY_ENABLED = FALSE`, créditos sintéticos `FCRED` (`int64`).

---

## 1. Síntese dos Relatórios Internos (Terminal 1 & Terminal 2)

1. **Arquitetura NextGen (`core-zero-research/reports/terminal-03-frontend-upgrades.md`, `competitive-architecture-matrix.md`, `core-zero-next-generation-roadmap.md`):**
   - Shell **Next.js 16 + React 19** com BFF estritamente `server-only`, mantendo credenciais e cabeçalhos internos fora do bundle client-side.
   - **Renderização Híbrida Seletiva (PixiJS v8 + SVG):** `dice` e `coinflip` mantêm SVG/CSS leve e acessível (`0 KB` de runtime WebGL na carga inicial); `roulette_eu` e `slots_3x1` ganham módulo **lazy (`next/dynamic`, `ssr: false`)** em `PixiJS v8` com fallback automático para SVG em `webglcontextlost`, ausência de WebGL ou `prefers-reduced-motion: reduce`, respeitando `Math.min(devicePixelRatio, 2)`, limite de FPS e `destroy(..., { children: true, texture: true, textureSource: true })` ao desmontar.
   - **Blind Math & Verificação Independente:** o cliente nunca usa `Math.random()` nem prevê ou altera sorteios; apenas consome `render_hints`, `param_schema`, `declared_distribution`, `PlayerRoundView` (`STRIP_SECRETS`) e dispara verificação independente pós-rotação (`POST /v1/verify` em `:8181`).
2. **Contratos T2 09B (`09b-player-frontend-contract.md`, `sim-report-openapi.yaml`, `09b-statistical-validation.md`):**
   - `:8181` (Sim Report Service, OpenAPI 3.0.3, somente-leitura) expõe `/healthz`, `/readyz`, `/v1/models`, `/v1/models/{model_id}`, `/v1/models/{model_id}/distribution`, `/v1/simulations`, `/v1/simulations/{experiment_id}`, `/v1/simulations/{experiment_id}/export?format=json|csv|jsonl` e `POST /v1/verify`.
   - `:8081` adiciona `DELETE /v1/sessions/{session_id}` e `GET /v1/rounds/{round_id}/player-view` (`STRIP_SECRETS` — nunca expõe semente ativa antes da rotação).
   - Validação progressiva documentada (`seed=20260402`, `N = 100.000 -> 1.000.000 -> 10.000.000`) fornece `quantiles` (`p05`, `p50`, `p95`, `p99`, `p99_9`), `empirical_cdf`, `tail_risk` (`cvar_top_1pct`, `cvar_top_0_1pct`, `etl_40x`, `max_observed_multiplier`), `chisquare`, `analysis_limitations` e `certification_disclaimer` obrigatório.
   - Regra estrita de transparência: quando `:8081` ou `:8181` estiverem offline, exibir exclusivamente estado explícito (`UNAVAILABLE`) e fichas rotuladas `DOCUMENTED_FIXTURE` — nunca apresentar fixture estática como dado vivo (`OBSERVED_LIVE`).

---

## 2. Avaliação dos 6 Repositórios Complementares

| Repositório | Licença | Decisão | Justificativa Técnica e Impacto em Bundle / CSP / A11y |
| :--- | :--- | :--- | :--- |
| `motiondivision/motion` | `MIT` | **Rejeitar (Redundante)** | Adiciona ~25–30 KB gzipped no client para transições que CSS (`@keyframes` + `transition` + `prefers-reduced-motion`) e Pixi ticker já cobrem com zero overhead em rotas sem animação complexa. |
| `pmndrs/react-three-fiber` | `MIT` | **Rejeitar (Redundante/Pesado)** | Exige `three` (>150 KB gzipped) para cena 3D WebGL sem ganho funcional nos 4 modelos 2D (`dice`, `coinflip`, `roulette_eu`, `slots_3x1`), elevando uso de VRAM e tempo de parse JS. |
| `d3/d3` | `ISC` | **Rejeitar (Substituído por SVG nativo)** | Pacote guarda-chuva traz utilitários de DOM/zoom/geo desnecessários; escalas lineares e paths de CDF empírica vs teórica cabem em `<svg>` React tipado (`< 5 KB`), sem mutação imperativa de DOM. |
| `apache/echarts` | `Apache-2.0` | **Rejeitar (Pesado)** | Runtime completo >300 KB gzipped + canvas menos amigável a leitores de tela que `<svg>` com `aria-label` e tabela HTML alternativa sincronizada. |
| `airbnb/lottie-web` | `MIT` | **Rejeitar (CSP/Assets)** | Build completo usa `eval` (viola CSP estrita sem `unsafe-eval`); mesmo `lottie_light` (~60 KB) depende de JSONs de animação externos, abaixo da flexibilidade programática do Pixi v8 / SVG. |
| `dequelabs/axe-core` (`@axe-core/playwright`) | `MPL-2.0` / `MIT` | **ADOTAR (`devDependency`)** | Auditoria automatizada WCAG 2.0 A/AA integrada ao Playwright E2E com **0 bytes** enviados ao bundle de produção (`apps/player/.next`). Licença compatível para ferramenta de teste (`devDependency`). |

**Dependência de renderização adotada seletivamente:** `pixi.js` v8 (`MIT`, verificada em `core-zero-research/reports/licenses/license-provenance-audit.md`) — carregada apenas via `next/dynamic(..., { ssr: false })` ao abrir modelos `roulette_eu` ou `slots_3x1`. Nenhum sprite, áudio ou asset proprietário de terceiros foi copiado; todos os visuais são desenhados programaticamente via vetores SVG e primitivas `Graphics`/`Text` do Pixi.

---

## 3. Decisões Arquiteturais Resultantes para a Missão 09C

1. **Isolamento Cross-App de Cookies (`:3000` vs `:3002`):** browsers compartilham cookies por hostname (`127.0.0.1`) entre portas distintas (RFC 6265). Para impedir colisão entre sessão administrativa em `:3000` (`igc_access`, `igc_refresh`, `igc_csrf`) e sessão do jogador em `:3002`, o BFF do Player traduz cookies para prefixo próprio (`czp_access`, `czp_refresh`, `czp_csrf`) e rejeita papéis administrativos com `403 ADMIN_ROLE_FORBIDDEN_IN_PLAYER`.
2. **Design System NextGen:** tokens CSS `oklch`/hex via `var(--...)` já existentes no `apps/player/src/app/globals.css`, botões `min-h-11` (`>= 44px`), contraste WCAG AA, zero gradientes roxos de IA, zero texto com `Math.random()` em `renderer/**` ou `simulation/**`.
3. **Resiliência Offline-First Honesta:** endpoints BFF (`/api/simulations`, `/api/simulations/[id]`, `/api/simulations/[id]/export`, `/api/models/[model]/distribution`, `/api/verify`, `/api/rounds/[id]/player-view`) consultam `:8181`/`:8081` quando online e retornam `DOCUMENTED_FIXTURE` explicitamente rotulado ou `503 SERVICE_UNAVAILABLE` quando offline (proibido simular RNG no frontend).
