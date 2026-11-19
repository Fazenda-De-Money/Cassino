# Auditoria Visual & Técnica — Esmeralda Clássica (`04A.2`)

Comparação direta entre a **Proposta A — Esmeralda Clássica** aprovada ([proposta-a](file:///home/curto-circuito/Documentos/DEV/core-zero-research/7bet-reference/desktop/art-direction-04a1/proposta-a/index.html)) e a implementação em produção local na porta experimental `http://127.0.0.1:3302/` (worktree `core-zero-t03-shell-04a`).

---

## 1. Comparação com a Proposta A Aprovada (`1024..1920 px`)

| Elemento | Proposta A Aprovada | Implementação Viva (`:3302`) | Veredito |
| :--- | :--- | :--- | :--- |
| **Faixa Experimental** | `#f3f5f8` / `#1c1f28`, 1 linha discreta `FCRED` | Idêntica (`min-h-7`, `Ambiente experimental CORE_ZERO...`) | Paridade exata |
| **Header Desktop (`64 px`)** | `◆ corezero.`, `Entrar`, `Criar Conta`, `?` | Idêntico + alternância de tema e estado autenticado PAM preservado | Paridade exata |
| **Navegação Horizontal (`48 px`)** | 7 links centrados, pílula ativa `#16b364` | 7 links centrados (`Explorar`..`Carteira FCRED`), `ArrowLeft/Right`, compacto `1024–1179 px` | Paridade exata |
| **Banner Panorâmico** | Full-bleed `hero-a-emerald.jpg`, título 40 px + 2 CTAs + 3 dots | `/art/emerald/hero-emerald.jpg`, alturas `280 / 300 / 360 / 420 px` (`1024 / 1280 / 1440 / 1920`) | Paridade exata |
| **Busca, Filtros e Cards** | Busca `48 px` + 2 selects + 5 filtros + `Roleta Europeia` destaque e 3 cards alinhados | Busca, categoria, dinâmica, filtros rápidos e 4 cards ligados aos 4 modelos congelados `CATALOG_V1` | Paridade exata |
| **Atalhos & Rodapé** | 4 atalhos + 3 colunas | 4 atalhos com ícones Lucide (`Disc`, `LayoutGrid`, `Dices`, `Coins`) + `EmeraldFooter` 3 colunas | Paridade aprimorada |

---

## 2. Resoluções Auditadas (`Playwright` + `axe-core`)

| Resolução | Overflow H. | Header / Nav (`px`) | Alvos Mínimos | Imagens (`5/5`) | 1º Card Acima da Dobra? | `axe-core` WCAG 2A/2AA |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `1024×768` | `0 px` | `64 / 48` | `>= 44 px` | `5/5` (`0` falhas) | Sim (`< 768 px`) | Passou (`0` críticas/sérias) |
| `1280×720` | `0 px` | `64 / 48` | `>= 44 px` | `5/5` (`0` falhas) | Sim (`< 720 px`) | — |
| `1440×900` | `0 px` | `64 / 48` | `>= 44 px` | `5/5` (`0` falhas) | Sim (`< 900 px`) | `0` críticas/sérias (Dark + Light) |
| `1920×1080` | `0 px` | `64 / 48` | `>= 44 px` | `5/5` (`0` falhas) | Sim (`< 1080 px`) | — |

- Capturas salvas em `docs/player/screenshots/04a2/`: `emerald-1024x768.png`, `emerald-1280x720.png`, `emerald-1440x900.png`, `emerald-1920x1080.png`, `emerald-1920x1080-fullpage.png`.
- Base compartilhada congelada para Terminal 4: branch `feat/t03-48-emerald-tokens-assets`, commit **`cc9a292`** (tokens `f293273` + artes originais `cc9a292`).
- Escopo preservado: apenas `/` recebeu a nova direção visual; `/catalog`, `/simulation/*`, renderizadores Pixi/SVG e rotas BFF/PAM permaneceram intocados.
