# Missão 18C — Direção Artística de Autenticação (Esmeralda Bet)

## 1. Resumo Executivo

Foram implementadas **3 propostas autorais, funcionais e animadas** de autenticação para o **Player** (`apps/player`) e suas **3 versões administrativas correspondentes** para o **Backoffice** (`apps/backoffice`), incorporando a **logo oficial `ESMERALDA BET`**, os **cenários fotorrealistas em esmeralda e dourado**, o **Briefing Visual** do proprietário e a **simplificação do cadastro** (`Nome + Sobrenome + E-mail` com `synthetic_handle` automático único no backend PAM e senha com mínimo de 6 caracteres contendo ao menos 1 letra maiúscula e 1 minúscula).

Nenhuma rota canônica (`/login`) foi substituída; todas as propostas estão disponíveis em `/auth-preview/*` para avaliação local antes da promoção.

| Proposta | Player (`/auth-preview/*`) | Backoffice (`/auth-preview/*`) | Conceito visual |
|---|---|---|---|
| **A · The Emerald Entrance** | `/auth-preview/emerald-entrance` | `/auth-preview/emerald-entrance` | Fiel ao Briefing Visual: card translúcido centralizado sobre cenário fotorrealista com anel dourado `#D9B56A`, cristais esmeralda na base, campos em pílula e CTA luminoso `#10C27A` |
| **B · The Guardians** | `/auth-preview/guardians` | `/auth-preview/guardians` | Tríade T4 em camadas (`Touro Obsidiana`, `Guardião Lynx`, `Lebre de Jade`) sobre santuário esmeralda com respiração, piscada, movimento suave e interação por foco |
| **C · Emerald Motion** | `/auth-preview/emerald-motion` | `/auth-preview/emerald-motion` | Minimalismo editorial com card translúcido sobre fundo de seda esmeralda esfumada e sobriedade indicada ao console administrativo |

## 2. Simplificação do Cadastro e Segurança Preservada

- **Cadastro simplificado (`Nome + Sobrenome + E-mail`)**: removido o campo visível de `Identificador sintético (handle)` em `/register` e em `/auth-preview/*`. O endpoint `POST /api/v1/auth/register` (`apps/backoffice/src/app/api/v1/auth/register/route.ts`) e `registerPlayer` (`apps/backoffice/src/lib/services/auth/credentials-service.ts`) geram automaticamente um `synthetic_handle` único a partir de `Nome + Sobrenome`.
- **Política de senha e confirmador imediato por campo**: mínimo de 6 caracteres com ao menos 1 letra maiúscula (`A-Z`) e 1 letra minúscula (`a-z`), com validação instantânea por campo e transição lateral fluida (`slide + fade`) entre Entrar e Cadastre-se.
- **Conformidade §8 da Missão 18C**: nenhum botão fictício de login social (`Google`, `Apple`, `X`) foi adicionado; nenhum texto digitado pelo usuário é enviado a animações; RBAC e MFA TOTP do Backoffice permanecem intactos, sem cadastro público no admin.

## 3. Paleta de Cores e Tipografia

| Token | Hex | Aplicação |
|---|---|---|
| `--eb-emerald` | `#10C27A` | CTA primário em pílula, foco ativo e sinalização de validação |
| `--eb-emerald-dark` | `#0A5B3F` | Gradientes atmosféricos, luz indireta e profundidade do card |
| `--eb-charcoal` | `#0B1411` | Fundo principal e superfícies translúcidas escuras |
| `--eb-gold` | `#D9B56A` | Anel luminoso Art Déco, acentos metálicos e rótulos do console admin |
| `--eb-offwhite` | `#F5F7F4` | Títulos e texto primário |

- **Tipografia**: fontes self-hosted (`Noto Serif Display`, `Liberation Sans` para corpo/controles e `Liberation Mono` para códigos TOTP).

## 4. Assets e Stack

- **Assets de marca e cenários**: `esmeralda-bet-logo.webp` (`800x242`), emblema circular `esmeralda-bet-emblem.webp` (`256x256`), cenários fotorrealistas (`portal-emerald-gold.webp`, `portal-emerald-gold-mobile.webp`, `sanctuary-guardians-emerald.webp`, `editorial-silk-emerald.webp`) e os 19 arquivos `.webp` dos guardiões do Terminal 4 (`Touro Obsidiana`, `Guardião Lynx`, `Lebre de Jade`).
- **Motion & UI**: `motion@15.0.1` (MIT) para transição lateral (`slide + fade`) entre modos e feedback de foco/erro, respeitando `prefers-reduced-motion`.

## 5. Resultados de Testes, Acessibilidade e Performance

### 5.1 Builds, Suítes e Anti-padrões IA
- `apps/player`: `tsc --noEmit`, `next build` (59 rotas) e `vitest run` — **32/32 arquivos aprovados**.
- `apps/backoffice`: `tsc --noEmit`, `next build` e `vitest run` — **12/12 arquivos aprovados** (`54 passed | 3 skipped`).
- `ui-anti-padroes-ia`: **0 ocorrências P0** (`T01`–`T05`, `T10`).

### 5.2 Acessibilidade (`@axe-core/playwright`) e Matriz de Viewports
- **Axe-core** (6 rotas auditadas — 3 Player + 3 Backoffice): **0 violações `critical`**, **0 `serious`**, **0 totais** (`33–36` regras aprovadas por página, em [`axe-results.json`](./axe-results.json)).
- **Matriz de Viewports e `prefers-reduced-motion`** (`performance-report.json`): 42 checagens de layout (`320x568`, `360x800`, `390x844`, `430x932`, `768x1024`, `1440x900`, `1920x1080` nos 6 alvos) com **0 overflows horizontais** e **0 controles `< 44px`**; 6 checagens de `reduced-motion` confirmando `staticAttr: "true"` em todas as rotas.

### 5.3 Performance ([`performance-report.json`](./performance-report.json))

| Alvo | DOMContentLoaded (ms) | Load (ms) | FCP (ms) | Recursos | Transferência (bytes) | FPS estimado |
|---|---:|---:|---:|---:|---:|---:|
| `player/emerald-entrance` | 122 | 170 | 152 | 23 | 810.618 | 60 |
| `player/guardians` | 29 | 98 | 96 | 39 | 1.179.816 | 60 |
| `player/emerald-motion` | 25 | 86 | 76 | 22 | 753.529 | 61 |
| `admin/emerald-entrance` | 29 | 83 | 76 | 17 | 763.749 | 61 |
| `admin/guardians` | 20 | 59 | 108 | 19 | 848.509 | 60 |
| `admin/emerald-motion` | 23 | 74 | 48 | 16 | 706.681 | 60 |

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

- **Para o Player (`player.in100tiva.com`)**: **Proposta A (`The Emerald Entrance`)** entrega fidelidade máxima ao Briefing Visual, anel dourado luminoso, cristais esmeralda, card em pílulas com glassmorphism e **60 FPS** — ou **Proposta B (`The Guardians`)** caso deseje destaque direto aos guardiões do T4.
- **Para o Backoffice (`admin`)**: **Proposta C (`Emerald Motion`)** oferece fundo editorial em seda esmeralda, **60 FPS**, menor transferência (`706.681 bytes`) e leitura limpa para fluxos com MFA TOTP obrigatório.
