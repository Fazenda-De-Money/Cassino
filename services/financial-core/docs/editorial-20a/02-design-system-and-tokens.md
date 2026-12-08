# 02 — Design System Editorial, Tokens e Responsividade (Missão 20A)

> Direção: **Galeria Editorial Esmeralda Bet** sobre base de homologação sintética (`CORE_ZERO` permanece apenas interno).
> Fonte de verdade cromática: `docs/brand/design_tokens.json` (`#10C27A`, `#0A5B3F`, `#0B1411`, `#D9B56A`, `#F5F7F4`) acrescida dos refinamentos editoriais aprovados (`#10241B`, `#315748`, `#63F0B0`).

---

## 1. Registro de Marca (`MARCA`)

- **Marca pública:** Esmeralda Bet (`logo_simbolo.svg` e `logo_principal.svg` preservados).
- **Registro visual:** Vitrine editorial calma — **arte em primeiro plano, navegação sem ruído**. Zero banners promocionais, zero valores monetários fictícios nos cards, zero badges de "ao vivo", zero contadores falsos de jogadores.
- **Aviso obrigatório:** `Homologação • sem dinheiro real` visível no Hero, nos palcos de demonstração e na Central da Conta.
- **Anti-referências proibidas:** nunca usar recortes do mockup completo da home, nunca usar os banners com texto embutido (`23_14_31-7.png` / `23_14_32-8.png`) como plano de fundo final, nunca renderizar cards como imagem estática sem HTML acessível.

---

## 2. Paleta Semântica

| Token CSS | Hex | Papel editorial | Contraste mínimo |
| --- | --- | --- | --- |
| `--bg-canvas` | `#0B1411` | Fundo principal e leito das capas `contain` | Base escura |
| `--bg-surface` | `#10241B` | Header, hero container, barras e drawer | Superfície elevada |
| `--bg-card` | `#12211C` | Cards de lista, seções da conta e modais | `>= 4.5:1` com `--fg` |
| `--fg-primary` | `#F5F7F4` | Títulos, rótulos e texto principal | `~16.4:1` sobre `#0B1411` |
| `--fg-muted` | `#9EB5AC` | Subtítulos, metadados e avisos | `>= 7.2:1` sobre `#0B1411` |
| `--accent-primary` | `#10C27A` | CTA primário, chip selecionado e estado ativo | Texto `#04160F` (`>= 8.0:1`) |
| `--accent-secondary` | `#0A5B3F` | Botões secundários e superfícies de apoio | Texto `#F5F7F4` (`>= 7.8:1`) |
| `--accent-gold` | `#D9B56A` | Realce sutil em hover/foco editorial e molduras | Ornamento / borda |
| `--border-card` | `#315748` | Borda padrão `1px` das capas e inputs | Limite visual discreto |
| `--focus-ring` | `#63F0B0` | Anel de foco `:focus-visible` (`2px solid`, offset `2px`) | Alta visibilidade teclado |

---

## 3. Tipografia e Hierarquia

| Papel | Família | Desktop (px / line-height) | Mobile (px / line-height) | Regra |
| --- | --- | --- | --- | --- |
| Hero H1 | `Noto Serif Display, Georgia, serif` | `40–46 px / 1.12` | `24–28 px / 1.15` | Peso `600`, **normal (nunca itálico)** |
| Título de seção | `Noto Serif Display, Georgia, serif` | `26–30 px / 1.2` | `20–22 px / 1.2` | Peso `600`, sem itálico |
| Título da capa HTML | `Manrope, Inter, system-ui, sans-serif` | `15–16 px / 1.25` | `13–14 px / 1.25` | Peso `600`, máx. 2 linhas (apenas quando capa não traz título embutido) |
| Navegação / chips | `Manrope, Inter, system-ui, sans-serif` | `14–15 px / 1.4` | `13–14 px / 1.4` | Alvo mínimo `44 × 44 px` |
| Texto corrido | `Manrope, Inter, system-ui, sans-serif` | `15–16 px / 1.5` | `14–15 px / 1.5` | Máx. `65ch` em descrições |
| Microtexto | `Manrope, Inter, system-ui, sans-serif` | `12–13 px / 1.4` | `12–13 px / 1.4` | Avisos de homologação e digest |

---

## 4. Grade Responsiva (8 Viewports de Aceite)

| Faixa (CSS px) | Margem lateral | Destaques | Catálogo | Header / Hero / Navegação |
| --- | --- | --- | --- | --- |
| `320–389` | `12 px` | `2` colunas | `2` colunas | Header `56 px`, Hero `196 px`, tabs com scroll interno, bottom nav `62 px` |
| `390–767` | `16 px` | `3` colunas | `2` colunas | Header `56 px`, Hero `200 px`, **1ª linha de capas inicia em `y <= 490 px` em `390×844`**, bottom nav `62 px + safe-area` |
| `768–1023` | `24 px` | `4` colunas | `3` colunas | Header `64 px`, Hero `260 px`, bottom nav substituída pelo header superior |
| `1024–1279` | `32 px` | `5` colunas | `4` colunas | Header horizontal `66 px`, Hero `320 px`, sem sidebar fixa |
| `1280–1599` | `32 px` (max `1440`) | `6` colunas | `6` colunas | Header `68 px`, Hero `340 px`, gap `16 px` |
| `1600+` (`1920`) | Centralizado max `1440 px` | `6` colunas | `6` colunas | Fundo `#0B1411` ocupa toda a viewport |

---

## 5. Sistema Visual das Capas e Microinterações

- **Capas fornecidas (`touro-obsidiana`, `lebre-de-jade`, `guardiao-lynx`, `roleta`, `dados`):** exibir em proporção `4:5` com `object-fit: contain`, fundo `#0B1411`, borda `1px solid #315748`, `border-radius: 12px`. Como já trazem título embutido na arte, o nome vai em `<span class="sr-only">` e `aria-label` (sem repetir texto por cima da arte).
- **Demais 10 capas locais:** moldura `4:5` uniforme com título HTML limpo abaixo da ilustração (peso `600`, máx. 2 linhas).
- **Botão Favoritar:** elemento `<button>` separado no canto superior direito (`44 × 44 px`), `aria-pressed="true|false"`, transição de `120 ms`. Nunca dentro da âncora que abre o jogo.
- **Política de movimento:** botão `120 ms`, campo `150 ms`, card `160 ms`, drawer `260 ms`, troca de hero `200 ms` (somente manual, zero autoplay). `@media (prefers-reduced-motion: reduce)` e `[data-reduced-motion="true"]` zeram animações e translações.

---

## 6. Checklist Anti-Padrões IA (Zero P0)

- `T01` (P0) Zero gradientes roxo/violeta/rosa: **cumprido**.
- `T02` (P0) Zero `background-clip: text` / texto gradiente: **cumprido**.
- `T03` (P0) Zero `<h1>` em itálico (`font-style: normal` obrigatório): **cumprido**.
- `T04` (P0) Zero rótulo decorativo `uppercase + tracking-wider` acima do H1: **cumprido**.
- `T05` (P0) Zero card com borda lateral colorida (`border-l-4`): **cumprido**.
