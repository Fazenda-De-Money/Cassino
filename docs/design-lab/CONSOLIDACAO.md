# Consolidação do frontend — Player Esmeralda Bet

Branch local: `feat/identidade-logo-preloader`. Sem push e sem deploy. Status: **aguardando aprovação do proprietário**.

## 1. Causa real do retorno ao design antigo

O problema não era cache. Eram três causas no código:

1. O design aprovado existia só em `/design-lab/proposta-a`. Os cards abriam os jogos oficiais (`/demos/*` e `/simulation/*`), que usavam o shell antigo (`PlayerShell` → `AppShell`).
2. O botão voltar dos jogos tinha destino fixo: `href="/catalog"`, que era o catálogo antigo.
3. A **Lebre de Jade** voltava para `/mobile-shell-preview/game-lab-13d2`, um preview legado.

Não há service worker, middleware ou iframe envolvido. `public/` não tem `sw.js`, não existe `middleware.ts` ou `proxy.ts`, e os jogos não usam iframe.

## 2. Correção

1. **Origem canônica única.** O `PlayerShell` renderiza a moldura do design aprovado (`components/layout/canonical/CanonicalFrame.tsx`). Assim, todas as páginas oficiais (conta, simulação, carteira, verificação) passam a usar o design novo.
2. **Navegação centralizada.** `design-lab/shared/nav.ts › href()` mapeia cada tela para a rota oficial (`/`, `/catalog`, `/favorites`, `/recent`, `/account/*`).
3. **Voltar dos jogos** (`lib/navigation/game-return.ts`):
   - O card envia `?from=<rota+query>`, preservando categoria, busca e filtros.
   - O jogo valida esse destino com `resolveGameReturn` e bloqueia:
     - URLs externas, `//host`, `\` e esquemas como `javascript:`;
     - caracteres de controle;
     - `/api`, `/login`, `/register` e `/recover`;
     - outros jogos;
     - previews legados.
   - Sem contexto válido, o destino é `/catalog`.
   - Não usa `history.back()`.
   - A rolagem da lista de origem é guardada em `sessionStorage` e restaurada no retorno.
4. **URLs legadas** redirecionam (307) para as canônicas: `/profile`, `/settings`, `/security`, `/history`, `/help` e `/catalog?category=…`.

## 3. Matriz de rotas

| ROTA_ATUAL | ROTA_LEGADA | COMPONENTE | LAYOUT | DESTINO_DE_VOLTA | STATUS | CORRECAO |
|---|---|---|---|---|---|---|
| `/` | `/` (EmeraldHeroBanner + Showcase) | `ScreenA ""` | CanonicalFrame | — | OK | home antiga removida |
| `/catalog` | `/catalog` (366 linhas, `?category=`) | `ScreenA "catalogo"` | CanonicalFrame | — | OK | `?category=` → `?cat=` |
| `/favorites` | `/catalog?category=favorites` | `ScreenA "favoritos"` | CanonicalFrame | — | OK | rota nova, ui-store |
| `/recent` | `/catalog?category=recent` | `ScreenA "recentes"` | CanonicalFrame | — | OK | rota nova, ui-store |
| `/account`, `/account/*` (9) | `/profile`, `/settings`, `/security`, `/history`, `/help` | seções reais (PAM) | CanonicalFrame | — | OK | duplicatas viram redirect |
| `/wallet` | — | página real (GET /api/wallet) | CanonicalFrame | — | OK | moldura nova |
| `/wallet/deposit` | — | `DepositPanel` (visual) | CanonicalFrame | `from` ou `/` | NOVO | sem pagamento |
| `/demos/obsidian-bull`, `/demos/lunar-rabbit` | — | `ObsidianBullOfficialGame` | tela cheia | `from` ou `/catalog` | OK | `useGameReturnHref` |
| `/demos/imperial-tiger` | — | `ImperialTigerOfficialGame` | tela cheia | `from` ou `/catalog` | OK | `useGameReturnHref` |
| `/demos/guardian-lynx` | — | `GuardianLynxExperience` | tela cheia | `from` ou `/catalog` | OK | `useGameReturnHref` |
| `/demos/jade-hare` | `/mobile-shell-preview/game-lab-13d2` | `JadeHareExperience` | tela cheia | `from` ou `/catalog` | **CORRIGIDO** | destino legado removido |
| `/demos/mines`, `wheel`, `crash`, `jackpot` | — | `PortfolioGameShell` | tela cheia | `from` ou `/catalog` | OK | `useGameReturnHref` |
| `/simulation/{roulette_eu,slots_3x1,dice,coinflip,plinko,limbo}` | shell antigo | `EmeraldStageWorkspace` | CanonicalFrame | `from` ou `/catalog` | OK | `useGameReturnHref` |
| `/jogos/aviador-esmeralda` | voltava para `/` | `AviadorEsmeraldaGame` | tela cheia | `from` ou `/catalog` | OK | `useGameReturnHref` |
| `/jogos/arcade/{plinko,lines,ways,cluster,scatter,parol-nights}` | voltava para `/` | `ArcadeGameFrame` | tela cheia | `from` ou `/catalog` | OK | `useGameReturnHref` |
| `/jogos/pg` | página sem shell | lobby PG Soft | CanonicalFrame | — | OK | moldura + item no menu |
| `/login`, `/register`, `/recover` | — | `EmeraldEntranceScene` (auth real) | próprio | — | MANTIDO | autenticação intocada |

## 4. Legado classificado

- **SAFE_TO_REMOVE**, já removidos em 5 commits:
  - `AppShell`, `DesktopHeader`, `DesktopNavigation`, `EmeraldFooter`, `InformativeBanner`, `AccountMenu` e `NotificationBell`;
  - `home/EmeraldHeroBanner`, `home/EmeraldHomeShowcase` e `account/AccountShell`;
  - `ui/Drawer`, `ui/EsmeraldaBrandMark`, `config/navigation.ts` e o catálogo antigo;
  - as páginas duplicadas `/profile`, `/settings`, `/security`, `/history` e `/help`.
- **LEGACY_SHARED**, mantidos porque são genéricos e podem ser usados por outras worktrees: `ui/Dropdown`, `ui/IconButton`, `layout/ResponsiveContainer`, `layout/shell-contracts` e `layout/mobile/*` (ainda usados pelos previews).
- **LEGACY_DIAGNOSTIC**: `/mobile-shell-preview/*`, `/auth-preview/*`, `/storybook`, `/diagnostics`, `/admin` e `/simulation` (estúdio). Ficam isolados e fora da navegação do Player.
- **LEGACY_UNUSED** sem remoção: `auth/AuthLayout`, porque pertence à área de autenticação, que não pode ser alterada.

O histórico Git preserva tudo o que foi removido.

## 5. Carteira e depósito

- `WalletHeader` (`components/layout/canonical/`):
  - Lê **somente** o contrato existente `GET /api/wallet` e não cria endpoint.
  - Estados: `WALLET_LOADING`, `WALLET_AVAILABLE`, `WALLET_HIDDEN`, `WALLET_UNAVAILABLE` e `WALLET_ERROR`.
  - Em erro ou indisponibilidade, nunca mostra `R$ 0,00`.
  - O `localStorage` guarda só a preferência "ocultar saldo", nunca valores.
- Menu da carteira:
  - Desktop: dropdown ancorado ao header.
  - Mobile: folha inferior.
  - Fecha pelo botão, pela tecla Escape e por clique fora, devolvendo o foco ao botão do saldo.
- `/wallet/deposit` é apenas visual: valor demonstrativo com validação e PIX representado sem QR Code e sem chave. O botão final fica desabilitado. Não há gateway, coleta de dados bancários ou chamada de rede.
- Preloader: `components/ui/ChipPreloader` em `app/loading.tsx`. Só aparece enquanto a rota realmente carrega.

## 6. Evidências

As evidências ficam fora do repositório, em `/home/curto-circuito/Documentos/DEV/design-lab-evidencias/`.

- `navegacao/resultados.json`: testes A–J nos 22 jogos do catálogo (15 originais + Aviador + 6 arcade da main).
  - **184 execuções, 0 falhas.** Cada execução registra a rota de retorno real.
  - O teste G (voltar interno) está coberto por A, B, C e H. A checagem confirma `.pa-canon` presente e nenhum marcador do shell antigo.
- `navegacao/*.webm`: vídeos desktop e mobile do fluxo home/catálogo → jogo → voltar → URL legada.
- `canonico/qa-canonico.json`: 9 viewports × 8 páginas.
  - **72 checagens:** 0 overflow horizontal e 0 alvos de toque abaixo de 44 px no header, carteira, navegação inferior e depósito.
  - **axe WCAG 2 A/AA** em 390 e 1366 px: 0 violações críticas ou sérias.
- `canonico/01…12-*.png`: header desktop e mobile, carteira aberta, saldo oculto, depósito desktop e mobile, jogo aberto e retorno à home.
- Unitários: 47 arquivos e 188 testes passando (após rebase na `main`), incluindo `game-return.test.ts` (open redirect) e `wallet-header.test.tsx` (estados, foco e ausência de `R$ 0,00`).

## 7. Limitações (sem PASS declarado)

1. **Carteira com sessão real não foi vista.**
   - O PAM local responde `PAM_MISCONFIGURED`, porque falta o segredo do BFF. O header real mostra "Entrar/Criar conta".
   - Os estados da carteira foram validados em `/design-lab/carteira`, com fixtures identificadas, e em testes unitários.
2. **Os specs e2e antigos em `apps/player/tests/e2e/`** (shell antigo, `mobile-shell-preview` etc.) não foram atualizados. Eles devem falhar nos seletores do shell removido e precisam ser revisados.
3. **Teclado virtual e safe areas** foram cobertos por CSS (`env(safe-area-inset-*)`, `inputMode="decimal"`), sem teste em aparelho físico.
4. **Os redirects legados são temporários (307).** Trocar para permanentes depois de validar links externos.
5. **O código do design canônico ainda está em `src/design-lab/a` e `shared`.**
   - O Player o importa de lá.
   - Mover para um módulo próprio é refatoração pendente, de baixo risco: são renames.
