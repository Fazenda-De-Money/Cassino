# Catálogo de Design System NextGen — Player Frontend (`09C`)

**Escopo:** Tokens, componentes UI reutilizáveis, padrões de acessibilidade (WCAG 2.0 AA) e limites anti-padrão do Player Frontend (`apps/player`).

---

## 1. Tokens Semânticos & Tema

Definidos em `apps/player/src/app/globals.css` exclusivamente via CSS custom properties (`--background`, `--surface`, `--card`, `--foreground`, `--muted`, `--muted-foreground`, `--primary`, `--primary-foreground`, `--border`, `--success`, `--warning`, `--danger`):

- Alternância claro/escuro sincronizada por `useUiStore` (`theme`), sem flashes ou valores hex hardcoded em componentes `.tsx`.
- Fontes do sistema + `monospace` tabular (`tabular-nums`) para valores em `FCRED` (`int64`), `spec_digest` SHA-256, quantis e métricas de risco (`CVaR` / `ETL`).
- Proibido gradiente decorativo roxo, `bg-clip-text` em headlines e avisos `border-l-* bg-*-50`.

## 2. Regras de Ergonomia, Alvos Táteis & Movimento

- **Alvo Tátil:** todos os botões (`<Button>`) e links primários de ação adotam `min-h-11` (`44 px`).
- **Largura de Leitura:** parágrafos explicativos restritos a `max-w-[65ch]`.
- **Acessibilidade:** link skip-to-content (`#main-content`), `aria-live="polite"` para fases do renderizador/status HTTP, navegação por teclado com `focus-visible:ring-2` e fallback tabular acessível para cada gráfico SVG.
- **Movimento Funcional:** transições CSS `150ms–300ms ease-out`; `prefers-reduced-motion` respeitado no DOM e no ticker do PixiJS v8.

## 3. Inventário de Componentes NextGen

| Componente | Caminho | Responsabilidade |
| :--- | :--- | :--- |
| `PlayerShell` | `src/components/layout/PlayerShell.tsx` | Shell responsivo, 2 grupos de navegação, status das 6 portas locais e badge de proveniência. |
| `ConnectivityBadge` | `src/components/ui/ConnectivityBadge.tsx` | Etiqueta unificada `ONLINE`, `LIVE_GAME_ENGINE`, `LIVE_SIM_REPORT`, `LIVE_SERVICE`, `DOCUMENTED_FIXTURE`, `UNAVAILABLE`. |
| `MathVerificationPanel` | `src/components/verification/MathVerificationPanel.tsx` | Auditoria commit-reveal (`STRIP_SECRETS`), bloqueio de rodada ativa e exportação sanitizada JSON/CSV. |
| `PresentationStage` | `src/components/renderer/PresentationStage.tsx` | Seleção lazy PixiJS v8 (`roulette_eu`/`slots_3x1`) vs SVG (`dice`/`coinflip`) + `RendererErrorBoundary` + `webglcontextlost`. |
| `AdvancedStatCharts` | `src/components/simulation/AdvancedStatCharts.tsx` | Gráficos `<svg>` + tabelas de fallback: RTP Teórico vs Observado, CDF empírica vs paytable, Quantis/CVaR/ETL e comparação progressiva `100k/1M/10M`. |
