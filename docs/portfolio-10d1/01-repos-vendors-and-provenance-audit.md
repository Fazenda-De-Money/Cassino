# Missão 10D.1 — Auditoria de Repositórios, Fornecedores Públicos e Direção de Produto

**Data:** 2026-12-04 · **Modo:** `LOCAL_ONLY = TRUE` · **Identidade:** Esmeralda Clássica.

## 1. Auditoria Individual dos 4 Repositórios GitHub Obrigatórios (`ETAPA A`)

| Repositório | Branch / SHA | Stack / Arquivos | Jogos Reais vs Agregador | Riscos de Segurança | Licença & Permissão |
|---|---|---|---|---|---|
| `Casino-Scripts-com/BrixCasino-Script` | `main` · `6d66e12d4b` (2026-01-11) | PHP, Laravel Blade, jQuery, Flot, Socket.io · 35.766 arq. (inclui `node_modules` e `__MACOSX` commitados) | Telas locais em Blade/jQuery (`mines.blade.php`, `wheel.blade.php`, `crash.blade.php`, `jackpot.blade.php`, `dice.blade.php`); `slots.blade.php` é agregador externo (`providersSlots`) | `node-telegram-bot-api`, `mysql`, variáveis inline em Blade, dependências obsoletas | `license: null` -> **`LICENSE_BLOCKED`** (Zero código/asset copiado) |
| `swaga/Casino-scripts` | `main` · `5c72a8e052` (2024-05-24) | React CRA, MUI, Redux, `react-custom-roulette` · 64 arq. | Apenas roleta simples (`Roulette.js` / `RouletteGame.js`, array não europeu) + módulo Web3 (`BuyTokens`/`WithdrawTokens`) | Acoplamento Web3/`contractsService` fora de escopo | `license: null` -> **`LICENSE_BLOCKED`** (Zero código/asset copiado) |
| `Baterka/CSGOHunt.com-Copy` | `master` · `768d22f8f9` (2024-04-25) | Express 4.15, EJS, MySQL, Passport-Steam, Socket.io · 104 arq. | `CoinFlip` (`views/coinflip.ejs`, `public/js/coinflip.js`) e `Jackpot` (`views/jackpot.ejs`, `public/js/jackpot.js`) | `Math.random()` em seed de cliente, Express 4.15/axios antigos, dependência Steam bot | `license: null` -> **`LICENSE_BLOCKED`** (Zero código/asset copiado) |
| `chayawolfe/sportsbook-casino-platform` | `main` · `17e2da0988` (2026-10-26) | React 19, TypeScript, MUI v7, framer-motion · 635 arq. | Shell/agregador apenas (`getSlotGames`, `getAgCategory`, NFT/VIP/Wallet) — zero motores de jogo locais | NFT/wallet/crypto extras incompatíveis com escopo educacional | `license: null` -> **`LICENSE_BLOCKED`** (`REFERENCE_ONLY` estrutural) |

**Decisão técnica:** Todos os 4 repositórios possuem `license: null` no GitHub (`LICENSE_BLOCKED`). Nenhum arquivo, estilo, sprite, áudio ou lógica foi reutilizado; todas as 8 interfaces do CORE_ZERO são 100% autorais em Esmeralda Clássica.

## 2. Investigação de Referências Públicas e Plataformas

### 2.1 Status das Plataformas Indicadas
- `https://7bet.lt/en/casino`: **`OBSERVED`** — lobby público `HTTP 200`, cards visuais limpos com categoria e busca; acesso aos modos `/demo` bloqueado atrás de login 21+.
- `https://go.aff.estrelabetpartners.com/a90wzmqq` (`estrelabet.bet.br`): **`UNAVAILABLE`** — bloqueio Cloudflare `HTTP 403` no link de afiliado e redirecionamento regulatório `HTTP 302 -> brasilsembets.gov.br` na raiz (não contornado).
- `https://jogaralfa.bet/xee66490a` (`cassino.alfa.bet.br`): **`UNAVAILABLE`** — resposta Cloudflare `HTTP 405` e redirecionamento regulatório `HTTP 302 -> brasilsembets.gov.br` (não contornado).

### 2.2 Os 12 Jogos Públicos e Lições Visuais (`DOCUMENTED` via material público oficial)
- **PG Soft (`Fortune Tiger`, `Fortune Monkey`):** Stage vertical ocupa ~65–70% do viewport mobile; 1 botão circular principal de giro na zona do polegar; regras, áudio e histórico recolhidos em menu secundário.
- **TaDa Gaming (`Fortune Gems`, `Fortune Gems 2`, `Lucky Jaguar`, `Money Coming`, `Money Pot`, `Devil Fire 2`):** Palco central limpo sem formulários paralelos; 1 CTA primário inferior; barra de status de 1 linha; engrenagem/info discreta no canto.
- **Pragmatic Play (`Gates of Olympus`, `Sweet Bonanza`):** Matriz central dominante, ações secundárias em drawer/modal, tipografia tabular legível sem caixas de telemetria sobre o palco.
- **BGaming (`Mines`, `Plinko`):** Tabuleiro 5×5 / pirâmide limpo ocupando o centro, apenas 1 ação primária + seletor mínimo de cenário; histórico/regras recolhidos.

## 3. Simplificação Aplicada ao Portfólio (`ETAPA B–E`)
- **Removido da área principal do Portfólio (`/mobile-shell-preview/portfolio/[game]`):** `DATA_SOURCE = SYNTHETIC_FIXTURE`, badge `SDK:*`, contadores `T:0 N:1`, `EmeraldStateLab`, e formulários técnicos de parâmetros.
- **Movido para divulgação progressiva (modal `ℹ Regras e Opções`):** aviso FCRED sem dinheiro real, toggles `Movimento Reduzido` e `Modo Acessível (SVG/Texto)`, 3 regras curtas e link opcional `"Abrir Estúdio Técnico"` apontando para `/mobile-shell-preview/stage/[model]`.
