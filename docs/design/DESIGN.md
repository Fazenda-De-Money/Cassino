# Direção Artística — CORE_ZERO Esmeralda Clássica (`DESIGN.md`)

> Especificação viva da identidade visual unificada do `apps/player` (`http://player.localhost:3402`) alinhada ao `CORE_ZERO_Briefing_Master_Esmeralda_30p.pdf`. Substitui a versão legada em `docs/player/DESIGN.md`.

## 1. Identidade Esmeralda Clássica
Instrumento experimental sobrio, tátil e legível em **Mobile First**. Evoca mesas clássicas em madeira, latão e vidro esmeralda sobre grafite fosco profundo, sem apelo comercial, urgência artificial nem estética de painel de infraestrutura. O console administrativo (`admin.localhost:3410`) mantém identidade **Slate isolada** sem contaminação cruzada.

## 2. Paleta Existente (`globals.css`)
- **Dark padrão (`:root`, 60/30/10):** `--background: #181a22` (canvas base), `--surface: #1f222e` / `--card: #222532` / `--popover: #2b2f40` (camadas elevadas), `--foreground: #f7f8fa`, `--muted-foreground: #b4bcd0`.
- **Acentos funcionais:** `--primary: #16b364` (`--primary-hover: #129a55`, `--primary-foreground: #07190f`), `--primary-soft: rgba(22, 179, 100, 0.14)`, `--accent-gold: #e5b54d` (`--accent-gold-soft: rgba(229, 181, 77, 0.14)`), `--destructive: #c82333`.
- **Light alternável (`[data-theme="light"]`):** `--background: #f6f8fb`, `--surface: #edf1f7`, `--card: #ffffff`, `--foreground: #151822`, `--muted-foreground: #4a5368`, `--primary: #0c7c43`, `--accent-gold: #8c5e08`.
- **Faixa experimental:** `--regulatory-bar-bg: #12141b` / `--regulatory-bar-fg: #d4dceb` (dark) e `#e9eef5` / `#1c2230` (light), evitando bloco branco estourado acima do header escuro.

## 3. Hierarquia Tipográfica
- **Display & UI Sans:** `"Ubuntu Sans", "Noto Sans", system-ui, sans-serif` — Display H1 Hero `30–40px` (`font-bold`, `tracking-[-0.02em]`, `leading-[1.12]`), Títulos de página `24–28px`, Seções `20px`, Cards `16–18px`, Corpo `15–16px` (`leading-[1.5]`, `max-w-[65ch]`), Metadados `12–13px`.
- **Monoespaçada:** `"Ubuntu Sans Mono", "JetBrains Mono", ui-monospace, monospace` obrigatória com `.tabular-nums` em saldos `FCRED`, RTP, SHAs, sequências e métricas.
- **Fontes banidas:** `Inter`, `Geist`, `Space Grotesk`, `Fraunces`, `Mona Sans`, `Plus Jakarta Sans`, `Recoleta`, `Instrument Sans`.

## 4. Superfícies, Bordas, Sombras e Profundidade
- **Escala de superfícies:** `canvas (--background)` -> `banda (--surface)` -> `card (--card)` -> `popover (--popover)`.
- **Bordas:** `--border-subtle` (`rgba(255,255,255,0.08)` no dark / `#dce2ec` no light) em divisores e faixas auxiliares; `--border` (`#363c52` / `#cbd3e1`) em cards e inputs; `--border-strong` (`--primary` em hover/foco).
- **Sombras e elevação:** `--elev-0: none`, `--elev-card: 0 2px 8px -2px rgba(0,0,0,0.28)`, `--elev-card-hover: 0 12px 26px -10px rgba(0,0,0,0.45)`, `--elev-2` em modais/drawers. Sem brilhos neon nem aninhamento de card dentro de card.

## 5. Espaçamentos e Container
- Escala estrita em múltiplos de **4px** (`4, 8, 12, 16, 20, 24, 32, 48, 64`).
- Container central (`ResponsiveContainer`): `max-w-[1120px]` (`--container-max`), padding horizontal `px-4 md:px-6`.
- Alturas estruturais desktop: barra superior experimental `min-h-7`, cabeçalho `h-16` (`64px`), subnavegação horizontal `h-12` (`48px`).

## 6. Componentes Compartilhados
- **Botões e links primários:** `min-h-11` (`>= 44px`), raio `6–8px`, `font-bold`, anel `focus-visible` de `2px solid var(--ring)` com `outline-offset-2`.
- **Subnavegação ativa:** preenchimento suave `--primary-soft` com indicador inferior de `2px` (`--primary`), evitando bloco verde chapado colado às bordas.
- **Cards de vitrine e catálogo:** moldura unificada `rounded-[12px] border border-[var(--border)] bg-[var(--card)] overflow-hidden`, topo ilustrado (`h-[214px]`, `object-cover`), corpo alinhado e rodapé com ações claras.
- **Skeletons:** formato idêntico ao card final (`CatalogCardSkeleton`) em carregamento ou `Suspense`.

## 7. Ilustrações e Palcos Ativos
- Artes originais exclusivas em `public/art/emerald/*.jpg` (`hero-emerald`, `model-roulette`, `model-slots`, `model-dice`, `model-coin`), com fallback textual elegante se houver falha de carga.
- Palcos interativos em `/simulation/[model]` usando PixiJS WebGL vetorial (`PIXI.Graphics` via polyfill estático auditado `pixi.js/unsafe-eval`) com fallback SVG/DOM determinístico e `@core-zero/consumer-lab@0.2.0`.

## 8. Estados de Interação
- Hover sutil em cards (`-translate-y-0.5` + `--border-strong`, `150ms ease-out`), hover cromático direto em botões, `:focus-visible` contínuo e `@media (prefers-reduced-motion: reduce)` zerando transições/escalas para `0.01ms`.
- Mensagens honestas de origem (`LIVE_READ_ONLY`, `DOCUMENTED_FIXTURE` / `SYNTHETIC_FIXTURE`, `UNAVAILABLE`) sempre rotulando dados sintéticos e `FCRED`.

## 9. Composição Mobile (`320–767px`) e Tablet (`768–1023px`)
- Sem rail lateral fixo e sem bottom-nav global; menu via `MobileHeader` + `MobileDrawer` (ownership T4) e `MobileSafeArea`.
- Em `768–1023px`, vitrine em grade equilibrada `2×2` evitando deformação horizontal do card em destaque; cabeçalhos de seção nunca quebram ações como `Ver todos` em múltiplas linhas.

## 10. Composição Desktop (`1024–1179px` e `>= 1180px`)
- Cabeçalho `64px` + barra horizontal `48px` com atalhos de teclado (`ArrowLeft`/`ArrowRight`/`Home`/`End`).
- Em `>= 1024px`, primeira dobra exibe o Hero Esmeralda e inicia a fila assimétrica (`1.35fr 1fr 1fr 1fr`) dos 4 modelos sem rolagem excessiva.

## 11. Uso Moderado de Transparência e Consistência dos Materiais
- Permitido apenas em **scrims direcionais** sobre fotografia (`linear-gradient(90deg, ...)` garantindo contraste mínimo `4.5:1`), pílulas discretas sobre mídia (`bg-[#181a22]/90`) e botão secundário sobre o banner.
- Proibido `backdrop-blur` empilhado em badges/cards, transparência em formulários críticos ou inversão para "vidro" em superfícies opacas.
