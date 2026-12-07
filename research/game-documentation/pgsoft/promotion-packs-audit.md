# Auditoria de Promotion Packs — Catálogo Oficial PG Soft (`14D.1`)

- **Fonte auditada:** `https://www.pgsoft.com/download/` (captura HTTP 200 em `research/game-documentation/pgsoft/_catalog/web-capture/`)
- **Título da página:** `PG Document Download | Pocket Games Soft | Difference Makes The Difference`
- **Política aplicada:** `LOCAL_ONLY = TRUE` · Referência documental estrita (`ALL_RIGHTS_RESERVED`)

## 1. Estrutura Observada no Portal Oficial

`[DOCUMENTADO — web]` O portal público de downloads da PG Soft apresenta:
1. **Abas superiores principais:** `Game Marketing` e `Company Logotype` (sob o cabeçalho `Game Resources Download`).
2. **Filtros de categoria e busca:** `Video Slot`, `Table Game`, seletor `Game Language` (`All Languages`, `English`, `Chinese Simplified`) e campo `Search by Game Name`.
3. **Colunas por título:** `Name`, `View Game`, e por idioma (`English` / `Chinese Simplified`) links para:
   - **PDF (`Game Information.pdf` / `Gameinformation_EN.pdf`):** ficha técnica e visual oficial do jogo (disponível diretamente via `View` em `/uploads/Games/Pdf/*.pdf`).
   - **ZIP (`Promotion Pack.zip` / `Promotion Packs.zip`):** pacote promocional em inglês (com equivalente `游戏素材.zip` em chinês simplificado), acionado via handler client-side na tabela (`Download`).

## 2. Mapeamento dos 12 Títulos PG Soft da Biblioteca

| ID Portal | Título | Slug CORE_ZERO | PDF Oficial (EN) | Promotion Pack Listado |
|---:|---|---|---|---|
| `169` | Fortune Snake | `fortune-snake` | `Fortune_Snake_Gameinformation_EN.pdf` | `Promotion Pack.zip` + ZH `游戏素材.zip` |
| `153` | Pinata Wins | `pinata-wins` | `Pinata_Wins_Gameinformation_EN.pdf` | `Promotion Pack.zip` + ZH `游戏素材.zip` |
| `149` | Fortune Dragon | `fortune-dragon` | `Fortune_Dragon_Gameinformation_EN.pdf` | `Promotion Pack.zip` + ZH `游戏素材.zip` |
| `129` | Fortune Rabbit | `fortune-rabbit` | `Fortune_Rabbit_Gameinformation_EN.pdf` | `Promotion Pack.zip` + ZH `游戏素材.zip` |
| `110` | Fortune Tiger | `fortune-tiger` | `Fortune_Tiger_Gameinformation_EN.pdf` | `Promotion Packs.zip` + ZH `游戏素材.zip` |
| `92` | Wild Bandito | `wild-bandito` | `Wild_Bandito_Gameinformation_EN.pdf` | `Promotion Packs.zip` + ZH `游戏素材.zip` |
| `83` | Fortune Ox | `fortune-ox` | `Fortune_OxGameinformation_EN.pdf` | `Promotion Pack.zip` + ZH `游戏素材.zip` |
| `78` | Lucky Neko | `lucky-neko` | `Lucky_Neko_Gameinformation_EN.pdf` | `Promotion Pack.zip` + ZH `游戏素材.zip` |
| `60` | Mahjong Ways 2 | `mahjong-ways-2` | `Mahjong_Ways_2_Gameinformation_EN.pdf` | `Promotion Pack.zip` + ZH `游戏素材.zip` |
| `53` | Fortune Mouse | `fortune-mouse` | `FortuneMouse_Gameinformation_EN.pdf` | `Promotion Pack.zip` + ZH `游戏素材.zip` |
| `50` | Mahjong Ways | `mahjong-ways` | `MahjongWays_Gameinformation_EN.pdf` | `Promotion Pack.zip` + ZH `游戏素材.zip` |
| `33` | Ganesha Gold | `ganesha-gold` | `Ganesha_Gold_Gameinformation_EN.pdf` | `Promotion Pack.zip` + ZH `游戏素材.zip` |

## 3. Conteúdo Declarado, Direito Autoral e Restrições de Uso

- `[DOCUMENTADO — p. 1 dos PDFs PG Soft]` Todos os PDFs exibem na capa: `© PG SOFT™. All Rights Reserved. This document along with all other promotional assets can be found at www.pgsoft.com/games. For sales enquires, email asia@pgsoft.com or europe@pgsoft.com`.
- `[DOCUMENTADO — web]` A disponibilidade pública na página `/download/` existe para parceiros comerciais/B2B e referência de marketing.
- `[INFERIDO]` Pacotes promocionais (`Promotion Pack.zip` / `Game Marketing`) tipicamente reúnem key art, renders de mascote/logos, screenshots e peças gráficas promocionais de produto B2B, e não código-fonte ou permissão open source.
- **Não execução e não redistribuição:** por governança da Missão `14D.1`, não baixamos/executamos pacotes `.zip` em runtime da aplicação e **não presumimos licença open source** a partir de links públicos.
- **Regra no CORE_ZERO:** `Promotion Packs` e `Game Information.pdf` permanecem **exclusivamente como referência documental fora do Git e fora do bundle** (`apps/player/`). Qualquer reutilização de ativos gráficos originais da PG Soft só é permitida mediante contrato/autorização comercial expressa (`asia@pgsoft.com` / `europe@pgsoft.com`). Na ausência dessa licença, todas as demonstrações `14D` usam arte 100% autoral ou explicitamente licenciada (ex.: SIL-OFL / MIT / criação própria).
