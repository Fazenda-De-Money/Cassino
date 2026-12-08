# 01 — Relatório Comparativo Antes/Depois e Aceite (Missão 20A.1)

> Escopo: refinamento da prova editorial executável em `http://127.0.0.1:4120` (`editorial-gallery-20a/`), preservando PostgreSQL 17, RLS, pacote portátil CAIS, SDK `0.2.0`, `EventBook V1` e worktrees `T2`/`T3`/`T4`.

---

## 1. Resolução de Conflitos entre Manuais (`19p` vs `20A.1`)

| Item | Manual 19p (`20A`) | Refinamento `20A.1` aplicado | Justificativa |
| --- | --- | --- | --- |
| Largura máxima desktop | `1440 px` | **`1280 px`** (`calc(100% - 48px)`) | Grade desktop 6 colunas mais legível em `1440×900` mantendo 1ª linha inteira visível (`bottom=852px <= 900px`). |
| Borda de cards e inputs | `#315748` | **`#2B483A`** (`--surface: #11241D`, `--card: #12241D`) | Reduz contraste excessivo sem criar segunda borda dourada sobre as 5 capas fornecidas. |
| Aviso de homologação no Hero | Dentro de `.hero-actions` ao lado do CTA | **Faixa `.homolog-strip` logo abaixo do Hero** | Evita competir com CTA e personagens no mobile (`390–430px`). |

---

## 2. Comparativo Direto Antes (`4a9dee8`) vs Depois (`20A.1`)

| Dimensão | Antes (`20A`) | Depois (`20A.1`) | Evidência / Medição |
| --- | --- | --- | --- |
| **Skip link** | `position: fixed; top: -64px` (deslocável em zoom/emulação) | Oculto via `.skip-link` (`left: -9999px; 1×1`), visível só em `:focus` / `:focus-visible` | `skipRestRight <= 0`; após `Tab`, visível (`h >= 44px`); `Enter` foca `#main-content` |
| **Header & Avatar** | 5 botões com bordas e rótulo textual `"Conta"` no mobile | Ícones SVG limpos sem bordas pesadas; avatar circular no mobile; busca sincronizada | `overflowX = 0` até `320 px` (`headerH = 56px` mobile / `68px` desktop) |
| **Ícones** | Pictogramas Unicode (`⌂`, `◈`, `♥`, `◉`) pequenos na barra inferior | Família SVG única `icons.js` (`22px` na bottom nav, `18px` nas categorias) | `bottomSvgs = [22,22,22,22]`, rótulos `12px`, `bottomNavH = 64px` |
| **Hero** | Arte desktop estreita no terço direito; aviso colado ao CTA | Trio reescalado em `~56%` diretos (`38–44%` escuros à esquerda); faixa separada | `LCP` local `56 ms` (`1440`) e `40 ms` (`390`), `CLS = 0` |
| **6ª capa & Favorito** | Tigre Imperial horizontal com faixas pretas; coração `44×44` visual grande | `10` capas normalizadas full-bleed `4:5`; `.fav-visual` `30px` (`mobile`) / `34px` (`desktop`) em toque `44×44` + `heartFilled` | `Tigre Imperial 3×3` preenchido `4:5`; solicitado master T4 ao final |
| **Overflow & A11y** | `overflow-x: clip` no `body`; sem focus trap completo no drawer | Removido `overflow-x: clip`; focus trap `Tab`/`Shift+Tab` + `Escape`; zoom `200%` testado | **`0` violações WCAG 2A/2AA (`axe-core`)** em Desktop Home, Account e Mobile Home |

---

## 3. Matriz de Medições Pós-Refinamento (`metrics-after.json`)

- **9 Viewports (`320×568`, `360×800`, `390×844`, `400×866`, `430×932`, `768×1024`, `1024×768`, `1440×900`, `1920×1080`):** todos com `overflowX = 0`, `brokenCount = 0`, `smallTargets = []`, `consoleErrors = []`, `httpErrors = []`.
- **Colunas (Destaques / Catálogo):** `2/2` (`320–360`), `3/2` (`390–430`), `4/4` (`768`), `5/5` (`1024`), `6/6` (`1440–1920`).
- **Acima da dobra:** `390×844` -> 1ª capa em `y = 426 px` (`<= 490 px`); `1440×900` -> 1ª linha completa encerrando em `bottom = 852 px` (`<= 900 px`).
- **Performance (Chromium Headless local `127.0.0.1:4120`):** `LCP` `36–108 ms`, `CLS = 0`, `TBT = 0 ms` (antes em `1440`: `LCP 96 ms`, `TBT 67 ms`). *Observação honesta: medição em rede loopback local sem cache frio de internet.*

---

## 4. Veredito Estruturado (20A.1)

| Chave | Status | Resumo Verificado |
| --- | --- | --- |
| `HEADER` | `PASS` | `56px` mobile / `68px` desktop, skip link visível apenas no foco, zero sobreposição até `320px`. |
| `HERO` | `PASS` | Banners limpos sem texto embutido, `200px` mobile / `336px` desktop, faixa de homologação separada. |
| `CARD_PARITY` | `PARTIAL_LOCAL` | `5` capas fornecidas preservadas, `10` locais normalizadas `4:5` sem faixas; capa exclusiva T4 de `Tigre Imperial 3×3` solicitada via handoff. |
| `ICONS` | `PASS` | Família SVG única (`icons.js`), `22px` na barra inferior, `18px` em categorias, favorito preenchido vs vazado distinto. |
| `MOBILE_NAV` | `PASS` | Barra fixa `64px + safe-area`, 4 itens iguais, `12px` texto, reserva `80px` no `<main>`, ocultação em palco `/demo/:id`, drawer `85vw` com focus trap. |
| `SEARCH` | `PASS` | Busca compartilhada header/catálogo/mobile com normalização de acentos e aliases (`"lebre"`, `"LEBRE"`, `"lince"`), ordenação e estado vazio real. |
| `A11Y` | `PASS` | `0` violações `axe-core` WCAG 2A/2AA, teclado completo, `prefers-reduced-motion`, zoom `200%` PASS, alvos `>= 44 px`. |
| `PERFORMANCE` | `PASS_LOCAL` | `LCP <= 108 ms`, `CLS = 0`, `TBT = 0 ms` em ambiente loopback sintético. |
| `BUILD` | `PASS` | `node --check` JS/MJS, `py_compile`, `go vet ./...`, `go test` auth/domain/telemetry PASS, anti-IA P0 `0` ocorrências, `gitleaks` pendente na etapa final deste lote. |
| `SCOPE` | `PASS` | Somente `core-zero-t01-nextgen`; PostgreSQL/RLS/SDK/EventBook intactos; zero dinheiro real; `Dragão de Jade` bloqueado fora do catálogo. |
| `PREVIEW_URL` | `ACTIVE` | `http://127.0.0.1:4120` (evidências antes/depois e vídeo `.webm` em `.runtime-nextgen/mission-20a1-evidence/`). |
