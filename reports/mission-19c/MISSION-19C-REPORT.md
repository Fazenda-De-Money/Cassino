# Relatório Técnico — Mission 19C (Esmeralda Bet · Product Experience)

- **Branch:** `feat/t03-mission-19c-esmeralda-bet-experience` (baseada em `feat/register-defer-birth-year-first-login` @ `1fb36afd`)
- **Marca pública:** Esmeralda Bet (`#10C27A`, `#0A5B3F`, `#0B1411`, `#D9B56A`, `#F5F7F4`)
- **Identificador interno preservado:** `CORE_ZERO` mantido internamente em código, pacotes e infraestrutura, removido da vitrine pública do jogador
- **Servidores em execução (homologação isolada):**
  - Player Portal: `http://127.0.0.1:3002`
  - Backoffice Administrativo: `http://127.0.0.1:3000`

---

## 1. Resumo das Entregas Implementadas

1. **Identidade Visual e Design System Esmeralda Bet (`7c02e158`, `2227db80`, `7337237b`)**
   - Assets vetoriais `logo_simbolo.svg` e `logo_principal.svg` em `apps/player/public/brand/` e `apps/backoffice/public/brand/`, além de `docs/brand/design_tokens.json`.
   - Tokens globais de paleta e movimento (`--motion-instant: 120ms`, `--motion-micro: 180ms`, `--motion-panel: 240ms`, `--motion-page: 320ms`) com suporte a `prefers-reduced-motion` e redução manual de movimento.
   - Primitivos compartilhados: `EsmeraldaBrandMark`, `IconButton`, `Switch`, `Dropdown`, `Drawer`, `PageTransition`, `Dialog`.
   - Preferências persistidas em `useUiStore` (`eb_player_prefs_v1`): idioma, tema, áudio/música/SFX, volume mestre, qualidade gráfica (`high`/`eco`), favoritos, jogos recentes e estado real de notificações.

2. **Navegação, Shells e Limpeza de Interface (`aa0c3118`, `b115d97e`, `8a17c9d7`)**
   - `DesktopHeader` (68px, marca Esmeralda Bet, busca global para `/catalog?q=...`, alternância de tema, `NotificationBell` e `AccountMenu`), oculto abaixo de `1024px` para evitar sobreposição com o `MobileHeader`.
   - `DesktopNavigation` com 8 links (Início, Jogos, Categorias, Clássicos, Favoritos, Recentes, Minha conta, Suporte) e navegação por teclado (`ArrowLeft`, `ArrowRight`, `Home`, `End`).
   - `MobileHeader` atualizado com `logo_simbolo.svg` + "Esmeralda Bet", `MobileDrawer` e `MobileBottomNav` compacto (4 ações, alvos >= 44px, `safe-area-inset-bottom`) ocultado automaticamente em `/demos/*`, `/simulation/*`, `/mobile-shell-preview/*`, `/login`, `/register`, `/recover`.
   - Termos técnicos (`CORE_ZERO` como marca pública, `SDK_VERSION`, `LIVE_READ_ONLY`, `SYNTHETIC_FIXTURE`, `CATALOG_V1`) removidos das superfícies primárias e isolados em `/diagnostics`.
   - Aviso explícito de homologação com créditos demonstrativos `FCRED` sem dinheiro real preservado sem alterar contratos internos (`SDK 0.2.0`, `EventBook V1`, `CATALOG_V1`, `PRESENTATION_V1`).

3. **Autenticação Unificada (Proposta A no Player · Proposta C no Backoffice)**
   - Player (`658136c3`, `781e101d`, `5097b1df`, `88d3b2fc`): `/login`, `/register` e `/recover` promovem `EmeraldEntranceScene`, preservando `resolveSafeRedirectPath`, MFA TOTP, limpeza de `?token=` na barra de endereço, fluxo completo de redefinição via `/api/auth/password-reset/confirm`, zero armazenamento de tokens em `localStorage` e preservação do fluxo de ano de nascimento pós-cadastro.
   - Backoffice (`c76539ce`): `/login` promove `<AdminAuthScene proposal="emerald-motion" />`, paleta Esmeralda Bet em `globals.css`, cabeçalho institucional no `AppShell`, mantendo MFA obrigatório, bloqueio de papel `PLAYER`, RBAC e isolamento em `:3000`.

4. **Home, Catálogo Unificado e Demonstrações T4 (`df2e8149`, `87d6a6da`, `d2205722`)**
   - Cartões e rotas isoladas dos jogos T4 integrados: `/demos/guardian-lynx` (`GuardianLynxExperience`) e `/demos/jade-hare` (`JadeHareExperience`).
   - Catálogo de produto (`product-catalog.ts`) com categorias `Todos`, `Destaques`, `Slots Temáticos`, `Clássicos`, `Outros`, além de trilhos e filtros reais de **Favoritos** e **Recentes**.
   - `EmeraldModelCard` (`GameCard`) com botão de favoritar >= 44px sem aninhamento de elementos interativos.

5. **Central da Conta (`/account/*`), Notificações Reais, Suporte e Limpeza (`838fd3ad` .. `6636f38a`)**
   - Rotas `/account`, `/account/profile`, `/account/security`, `/account/history`, `/account/preferences`, `/account/privacy`, `/account/responsible-use`, `/account/notifications` e `/account/support` com sidebar compacta no desktop e navegação com retorno mobile.
   - Rotas legadas `/profile`, `/security`, `/settings`, `/history` e `/help` preservadas delegando para os módulos compartilhados sem duplicação.
   - Integração exclusiva aos endpoints reais PAM/Player (`/api/pam/*`, `/api/auth/*`, `/api/history`, `/api/wallet`) sem simular segurança nem inventar canais falsos de suporte.

---

## 2. Gates de Qualidade, Testes e Auditoria Automatizada

### Player (`apps/player`)
- `pnpm lint`: 0 erros (24 warnings legados de `@next/next/no-img-element` / variável em spec E2E).
- `pnpm typecheck`: 0 erros (`tsc --noEmit`).
- `pnpm test`: **41 arquivos de teste aprovados, 147 testes aprovados (0 falhas)**, incluindo `tests/unit/mission-19c-product-experience.test.tsx`.
- `pnpm build`: concluído com geração de **71/71 rotas**.
- Anti-padrões IA (`ui-anti-padroes-ia` P0 grep em UI alterada): 0 ocorrências.

### Backoffice (`apps/backoffice`)
- `pnpm lint`: 0 erros (8 warnings de `@next/next/no-img-element`).
- `pnpm typecheck`: 0 erros (`tsc --noEmit`).
- `pnpm test`: **12 arquivos aprovados, 55 testes aprovados, 3 skipped (0 falhas)** — os 3 testes skipped referem-se à integração viva condicional com banco financeiro quando env externa está ausente.
- `pnpm build`: concluído com geração de **73/73 rotas**.

### Verificação ao Vivo em Produção (`scripts/capture-mission-19c.mjs`)
- **Servidores testados:** `http://127.0.0.1:3002` (HTTP 200) e `http://127.0.0.1:3000/login` (HTTP 200).
- **Capturas geradas (`reports/mission-19c/after/`):** 23 screenshots desktop (`1440x900`) e mobile (`390x844`), comparáveis à linha de base em `reports/mission-19c/before/`.
- **Vídeos (`reports/mission-19c/videos/`):** 3 gravações `.webm` (`flow-home-catalog-favorite.webm`, `flow-auth-tabs.webm`, `flow-account-center.webm`).
- **Matriz responsiva (`reports/mission-19c/responsive-matrix.json`):** 40 verificações (10 viewports de `360x800` a `1920x1080` × 4 rotas) com **`maxOverflowX: 0`**.
- **Acessibilidade (`@axe-core/playwright`, `reports/mission-19c/axe-results.json`):** **0 violações** (`violationCount: 0`, `seriousOrCriticalCount: 0`) em todas as 7 páginas auditadas (`/`, `/catalog`, `/login`, `/account`, `/account/preferences`, `/account/support`, Backoffice `/login`).
- **Console / Rede (`reports/mission-19c/performance-report.json`):** **`pageErrorCount: 0`**, **`brokenAssetCount: 0`**.

---

## 3. Histórico de Commits da Missão 19C

| Ordem | Commit | Escopo |
|---|---|---|
| 1 | `7c02e158` | Tokens Esmeralda Bet, logos vetoriais e cards T4 |
| 2 | `2227db80`, `7337237b` | Primitivos UI, motion acessível e `useUiStore` |
| 3 | `aa0c3118`, `b115d97e` | Navegação, `AccountMenu`, `NotificationBell`, `MobileBottomNav` e shells |
| 4 | `658136c3`, `781e101d`, `5097b1df`, `88d3b2fc` | Autenticação Player Esmeralda Bet (`/login`, `/register`, `/recover`) |
| 5 | `df2e8149`, `87d6a6da`, `d2205722` | Catálogo unificado, Hero, T4 demos, favoritos/recentes e `/diagnostics` |
| 6 | `838fd3ad`, `32310ff3`, `86eb3b7d`, `86dc682b` | Central da Conta (`/account`, `/account/profile`, `/account/security`) |
| 7 | `c81df1af`, `fc398eb0`, `15328d0f` | Preferências, Privacidade, Uso Responsável e delegação `/settings` |
| 8 | `a4fc709a`, `2978b6c2`, `3731523b`, `8dcd005a`, `6636f38a` | Histórico, Notificações, Suporte, limpeza de `/wallet`, erro e 404 |
| 9 | `c76539ce` | Identidade Backoffice e login institucional |
| 10 | `a94ef76b`, `8a17c9d7` | Suite de testes 19C e correções de header mobile, contraste WCAG AA e hidratação |
