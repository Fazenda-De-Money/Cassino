# Missão 18C — Direção Artística de Autenticação (Esmeralda Bet)

## 1. Resumo Executivo

Foram implementadas **3 propostas autorais, funcionais e animadas** de autenticação para o **Player** (`apps/player`) e suas **3 versões administrativas correspondentes** para o **Backoffice** (`apps/backoffice`), incorporando a **logo oficial `ESMERALDA BET`**, o **Briefing Visual** do proprietário e a **simplificação do cadastro** (`Nome + Sobrenome + E-mail` com `synthetic_handle` automático único no backend PAM e senha com mínimo de 6 caracteres contendo ao menos 1 letra maiúscula e 1 minúscula).

Nenhuma rota canônica (`/login`) foi substituída; todas as propostas estão disponíveis em `/auth-preview/*` para avaliação local antes da promoção.

| Proposta | Player (`/auth-preview/*`) | Backoffice (`/auth-preview/*`) | Conceito visual |
|---|---|---|---|
| **A · The Emerald Entrance** | `/auth-preview/emerald-entrance` | `/auth-preview/emerald-entrance` | Fiel ao Briefing Visual: card centralizado sobre anel dourado luminoso `#D9B56A`, cristais esmeralda na base e CTA pílula `#10C27A` |
| **B · The Guardians** | `/auth-preview/guardians` | `/auth-preview/guardians` | Tríade T4 em camadas (`Touro Obsidiana`, `Guardião Lynx`, `Lebre de Jade`) com respiração, piscada, movimento de tecidos, luz reativa ao estado e parallax |
| **C · Emerald Motion** | `/auth-preview/emerald-motion` | `/auth-preview/emerald-motion` | Minimalismo editorial com 1 única lâmina translúcida, fitas fluidas SVG, luz indireta e sobriedade indicada ao console administrativo |

## 2. Simplificação do Cadastro e Segurança Preservada

- **Cadastro simplificado (`Nome + Sobrenome + E-mail`)**: removido o campo visível de `Identificador sintético (handle)` em `/register` e em `/auth-preview/*`. O endpoint `POST /api/v1/auth/register` (`apps/backoffice/src/app/api/v1/auth/register/route.ts`) e `registerPlayer` (`apps/backoffice/src/lib/services/auth/credentials-service.ts`) geram automaticamente um `synthetic_handle` único a partir de `Nome + Sobrenome` (com sufixo aleatório em caso de homônimo).
- **Política de senha e confirmador imediato por campo**: mínimo 6 caracteres com ao menos 1 letra maiúscula (`A-Z`) e 1 minúscula (`a-z`), bloqueio de senhas comuns conhecidas e feedback imediato em cada campo (`onChange` / `onBlur`).
- **Conformidade §8 da Missão 18C**: nenhum botão fictício de login social (Google/Apple/X) foi adicionado; zero texto de campo é enviado a animações ou telemetria (apenas enums abstratos de estado `SceneSignal`); cookies `cz_player_*` / `cz_admin_*` host-only, CSRF same-origin, RBAC e MFA TOTP obrigatório no Backoffice permanecem 100% ativos.

## 3. Paleta de Cores e Tipografia

| Token | Hex | Aplicação |
|---|---|---|
| `--eb-emerald` | `#10C27A` | CTA primário em pílula (`#041A10` em foreground, contraste > 8:1), aba ativa, foco |
| `--eb-emerald-dark` | `#0A5B3F` | Gradientes atmosféricos, luz indireta, molduras secundárias |
| `--eb-charcoal` | `#0B1411` | Fundo principal e superfícies de card |
| `--eb-gold` | `#D9B56A` | Anel portal Art Déco, filetes metálicos, link de recuperação e console admin |
| `--eb-offwhite` | `#F5F7F4` | Títulos e texto primário (AA >= 4.5:1) |

- **Tipografia**: `Noto Serif Display` (OFL-1.1, self-hosted em `src/app/fonts/`, uso upright regular/bold em títulos) + `Liberation Sans` (corpo e controles) + `Liberation Mono` (códigos TOTP e metadados técnicos).

## 4. Inventário de Assets e Tecnologias

- **Assets**: 19 arquivos `.webp` dos guardiões do Terminal 4 (`bull/*`, `lynx/*`, `hare/*`, licença `ORIGINAL_IMPLEMENTATION`) + 2 arquivos da marca oficial (`brand/esmeralda-bet-logo.webp` `800x242` e `brand/esmeralda-bet-emblem.webp` `256x256`, licença `PROPRIETARY_OWNER_PROVIDED`), inventariados com SHA-256 em [`apps/player/public/art/auth-18c/asset-manifest.json`](../../apps/player/public/art/auth-18c/asset-manifest.json).
- **Bibliotecas e licenças**:
  - `next@16.2.9` (runtime `16.5.1`, MIT) & `react@19.2.3` (MIT)
  - `motion@15.0.1` (MIT — `layoutId` shared layout, transição lateral slide+fade e shake de erro)
  - `lucide-react@1.0.1` (ISC — ícones mínimos funcionais)
  - `@playwright/test@1.52.0` (Apache-2.0) & `@axe-core/playwright@4.14.1` (MPL-2.0)

## 5. Resultados de Testes, Acessibilidade e Performance

### 5.1 Builds, Suítes e Anti-padrões IA
- `apps/player`: `tsc --noEmit`, `next build` (59 rotas) e `vitest run` — **32/32 arquivos aprovados**.
- `apps/backoffice`: `tsc --noEmit`, `next build` e `vitest run` — **12/12 arquivos aprovados** (`54 passed | 3 skipped` pré-existentes de serviços externos).
- `ui-anti-padroes-ia`: **0 ocorrências P0** (`T01`, `T02`, `T03`, `T04`, `T05`, `T10`).

### 5.2 Acessibilidade (`@axe-core/playwright`) e Matriz de 7 Viewports
- **Axe-core** (6 páginas auditadas — 3 Player + 3 Backoffice): **0 violações `critical`**, **0 `serious`**, **0 totais** (`40–41` regras aprovadas por página, arquivo [`axe-results.json`](./axe-results.json)).
- **7 Viewports** (`320x568`, `360x800`, `390x844`, `430x932`, `768x1024`, `1440x900`, `1920x1080` nos 6 alvos): **0 overflows horizontais**, **0 controles < 44px**, navegação por teclado (`Tab`) verificada e `data-auth-static="true"` confirmado em 6/6 rotas sob `prefers-reduced-motion: reduce` + `?static=1`.

### 5.3 Performance (`performance-report.json`)

| Alvo | DOMContentLoaded (ms) | Load (ms) | FCP (ms) | Transferência (bytes) | FPS estimado |
|---|---:|---:|---:|---:|---:|
| `player/emerald-entrance` | 278 | 418 | 360 | 1.323.518 | 60 |
| `player/guardians` | 126 | 229 | 180 | 1.803.314 | 60 |
| `player/emerald-motion` | 70 | 230 | 244 | 1.323.953 | 24 |
| `admin/emerald-entrance` | 42 | 77 | 56 | 852.122 | 60 |
| `admin/guardians` | 22 | 62 | 84 | 950.108 | 60 |
| `admin/emerald-motion` | 30 | 66 | 44 | 852.122 | 56 |

*(Nota: em `player/emerald-motion`, `backdrop-filter: blur(12px)` sobre o SVG animado resultou em `24 FPS` no Chromium headless; para hardware modesto há fallback estático automático via `useMotionCapability`.)*

## 6. Evidências Capturadas (`reports/mission-18c/`)

- **Briefing de referência**: [`briefing-reference.jpg`](./briefing-reference.jpg)
- **Screenshots Desktop (`1440x900`) & Mobile (`390x844`)**:
  - Proposta A Player: [`player-emerald-entrance-desktop-1440x900.png`](./player-emerald-entrance-desktop-1440x900.png) · [`player-emerald-entrance-mobile-390x844.png`](./player-emerald-entrance-mobile-390x844.png)
  - Proposta B Player: [`player-guardians-desktop-1440x900.png`](./player-guardians-desktop-1440x900.png) · [`player-guardians-mobile-390x844.png`](./player-guardians-mobile-390x844.png)
  - Proposta C Player: [`player-emerald-motion-desktop-1440x900.png`](./player-emerald-motion-desktop-1440x900.png) · [`player-emerald-motion-mobile-390x844.png`](./player-emerald-motion-mobile-390x844.png)
  - Proposta A Admin: [`admin-emerald-entrance-desktop-1440x900.png`](./admin-emerald-entrance-desktop-1440x900.png) · [`admin-emerald-entrance-mobile-390x844.png`](./admin-emerald-entrance-mobile-390x844.png)
  - Proposta B Admin: [`admin-guardians-desktop-1440x900.png`](./admin-guardians-desktop-1440x900.png) · [`admin-guardians-mobile-390x844.png`](./admin-guardians-mobile-390x844.png)
  - Proposta C Admin: [`admin-emerald-motion-desktop-1440x900.png`](./admin-emerald-motion-desktop-1440x900.png) · [`admin-emerald-motion-mobile-390x844.png`](./admin-emerald-motion-mobile-390x844.png)
- **Vídeos `.webm` (Animações e Microinterações reais)**:
  - Proposta A: [`video-animation-emerald-entrance.webm`](./video-animation-emerald-entrance.webm) · [`video-microinteractions-emerald-entrance.webm`](./video-microinteractions-emerald-entrance.webm)
  - Proposta B: [`video-animation-guardians.webm`](./video-animation-guardians.webm) · [`video-microinteractions-guardians.webm`](./video-microinteractions-guardians.webm)
  - Proposta C: [`video-animation-emerald-motion.webm`](./video-animation-emerald-motion.webm) · [`video-microinteractions-emerald-motion.webm`](./video-microinteractions-emerald-motion.webm)

## 7. Recomendação Comparativa

- **Para o Player (`player.in100tiva.com`)**: **Proposta A (`Portal Esmeralda Bet`)** oferece fidelidade máxima ao Briefing Visual enviado, anel dourado luminoso, cristais esmeralda, carregamento rápido (`60 FPS`) e foco imediato no formulário centralizado — ou **Proposta B (`The Guardians`)** se a prioridade for protagonismo imediato dos personagens do T4.
- **Para o Backoffice (`admin`)**: **Proposta C (`Admin Emerald Motion`)** entrega sobriedade editorial, `56–60 FPS`, zero elementos lúdicos e leitura limpa para fluxos com MFA TOTP obrigatório.
