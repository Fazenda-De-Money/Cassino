# Biblioteca Documental Oficial de Jogos (`14D.1`) — `CORE_ZERO`

- **Política Permanente:** `LOCAL_ONLY = TRUE` · `REAL_MONEY_ENABLED = FALSE` · `REMOTE_PUBLICATION_ALLOWED = FALSE` · `CATALOG_V1 = FROZEN` · `PRESENTATION_V1 = FROZEN`
- **Escopo:** `17` títulos oficiais (`12` PDFs PG Soft + `2` PDFs e `1` página web TaDa Gaming + `2` páginas web Pragmatic Play) + catálogo oficial [`https://www.pgsoft.com/download/`](https://www.pgsoft.com/download/).
- **Regra de Propriedade Intelectual:** todos os PDFs (`source.pdf`), páginas renderizadas (`pages/`), capturas web (`web-capture/`) e textos extraídos (`extracted-text.json`) são mantidos **apenas localmente fora do Git (`.gitignore`) e nunca integrados ao bundle de `apps/player/`**.
- **Auditorias Complementares:**
  - Catálogo & Promotion Packs: [`pgsoft/promotion-packs-audit.md`](./pgsoft/promotion-packs-audit.md)
  - Ferramentas, Licenças & Isolamento: [`tools-and-governance.md`](./tools-and-governance.md)
  - Manifesto SHA-256 & Integridade (`18` fontes): [`library-manifest.json`](./library-manifest.json)

## 1. Matriz Comparativa Completa dos 17 Títulos

| # | Provedor | Título / Briefing | Fonte (Págs./Slices) | Versão / Data | Resolução / Aspect | Cilindros × Linhas | Mecânica Visual Principal | Posição do Personagem |
|---:|---|---|---|---|---|---|---|---|
| 1 | PG Soft | [`fortune-tiger`](./pgsoft/fortune-tiger/briefing/01-visual-reference.md) | PDF (`9p` lidas) | `1.0 r5` (`08/07/2025`) | `1080×2340` (`19.5:9`) | `3×3` (`5` linhas) | Feature escolhe 1 símbolo + sticky respin; `x10` em grid cheio | Topo (sobre telhado verde) |
| 2 | PG Soft | [`fortune-ox`](./pgsoft/fortune-ox/briefing/01-visual-reference.md) | PDF (`9p` lidas) | `1.0 r923` (`08/07/2025`) | `1080×2340` (`19.5:9`) | `3-4-3` (`10` linhas) | Reels `1` e `3` espelhados + `RESPIN UNTIL WIN`; `x10` em grid cheio | Base (abaixo do grid; salta em ouro no gatilho) |
| 3 | PG Soft | [`fortune-rabbit`](./pgsoft/fortune-rabbit/briefing/01-visual-reference.md) | PDF (`9p` lidas) | `1.0` (`08/07/2025`) | `1080×2340` (`19.5:9`) | `3-4-3` (`10` linhas) | `Prize Symbols` (`0.5x–500x`, `5 TO WIN!`) + `8 Fortune Spins` | Topo (pagode neon) |
| 4 | PG Soft | [`fortune-mouse`](./pgsoft/fortune-mouse/briefing/01-visual-reference.md) | PDF (`9p` lidas) | `1.0r749` (`08/07/2025`) | `1080×2340` (`19.5:9`) | `3×3` (`5` linhas) | `3 Wilds` fixos no Reel 2 + respin até vencer (`1000x` em 9 Wilds) | Base (Main) → Topo (Feature) |
| 5 | PG Soft | [`fortune-dragon`](./pgsoft/fortune-dragon/briefing/01-visual-reference.md) | PDF (`11p` lidas) | `1.0` (`08/07/2025`) | `1080×2340` (`19.5:9`) | `3×3` + Multiplier Reel (`5` linhas) | Multiplier Reel na base (`x2/x5/x10`) → 3 multiplicadores no topo em FS | Base dir. (Main) → Topo dir. (Feature) |
| 6 | PG Soft | [`fortune-snake`](./pgsoft/fortune-snake/briefing/01-visual-reference.md) | PDF (`10p` lidas) | `1.0` (`03/03/2026`) | `1080×2340` (`19.5:9`) | `3-4-3` (`10` linhas) | Stacked Wild 4 linhas no Reel 2 (`x10`) + sticky respin de 1 símbolo | Topo + dentro de R2 (Stacked Wild) |
| 7 | PG Soft | [`lucky-neko`](./pgsoft/lucky-neko/briefing/01-visual-reference.md) | PDF (`11p` lidas) | `1.0 r945` (`08/07/2025`) | `1080×2340` (`19.5:9`) | `6×5` dinâmico + topo `4×1` (`2.025–32.400 ways`) | *Wilds-on-the-Way* (moldura prata→ouro→Wild) + gato `+2x` por símbolo | Gatos decorativos/símbolo; santuário *shimenawa* no topo |
| 8 | PG Soft | [`mahjong-ways`](./pgsoft/mahjong-ways/briefing/01-visual-reference.md) | PDF (`10p` lidas) | `1.0` (`08/07/2025`) | `1080×2340` (`19.5:9`) | `5×4` (`1.024 ways`) | Cascata + barra `x1–x5` (`x2–x10` em FS) + peças douradas R2–4 viram Wild | Sem mascote (mesa/moldura imperial) |
| 9 | PG Soft | [`mahjong-ways-2`](./pgsoft/mahjong-ways-2/briefing/01-visual-reference.md) | PDF (`10p` lidas) | `1.0r792` (`08/07/2025`) | `1080×2340` (`19.5:9`) | `4-5-5-5-4` (`2.000 ways`) | Cascata + barra até `x5`/`x10` + R3 100% dourado em FS | Dragões imperiais flanqueando a barra |
| 10 | PG Soft | [`wild-bandito`](./pgsoft/wild-bandito/briefing/01-visual-reference.md) | PDF (`10p` lidas) | `1.0 r935` (`08/07/2025`) | `1080×2340` (`19.5:9`) | `5×4` (`1.024 ways`) | Cascata + multiplicador crescente (`+1x`) + `Gold Framed Symbols` em R2–4 | Sem mascote fixo no Main (Splash/FS/Popup) |
| 11 | PG Soft | [`ganesha-gold`](./pgsoft/ganesha-gold/briefing/01-visual-reference.md) | PDF (`8p` lidas) | `1.0 r463` (`02/10/2025`) | `1080×2340` (`19.5:9`) | `5×3` (`243 ways`) | Pórtico indiano + coleta de Wilds em FS escalando multiplicador até `x20` | Ganesha centralizado no nicho superior |
| 12 | PG Soft | [`pinata-wins`](./pgsoft/pinata-wins/briefing/01-visual-reference.md) | PDF (`11p` lidas) | `1.0` (`13/08/2026`) | `1080×2340` (`19.5:9`) | `5×3` (`20` linhas) | *Collapsing Reels* + `Gold Framed` (`x2–x100`) acumulados em FS | Piñata no topo; jovem festiva em Splash/FS/Win |
| 13 | TaDa | [`fortune-gems-2`](./tada/fortune-gems-2/briefing/01-visual-reference.md) | PDF (`1p` lida) | `PDF 1.5` (`23/08/2023`) | Ficha `900×1300`; game horizontal `[INFERIDO]` | `3×3` + **4º rolo multiplicador** (`3+1`) | 4º rolo exclusivo (`WIN MULTIPLIER`: `1x–15x` / `Wheel`) sincronizado às 5 linhas | Garuda dourado alado à esquerda no banner |
| 14 | TaDa | [`lucky-jaguar-500`](./tada/lucky-jaguar-500/briefing/01-visual-reference.md) | PDF (`1p` lida) | `PDF 1.7` (`09/01/2026`) | Ficha `1945×3155`; palco horizontal | `3×3` | `Super Wild` (até `500x`) + `Bonus Game` (`Lock & Respin` + `Full Table`) | Deus Jaguar à direita do grid |
| 15 | TaDa | [`lucky-jaguar`](./tada/lucky-jaguar/briefing/01-visual-reference.md) | Web (`11` slices) | Live (`Nov/2024`) | `1440×5375` / `390×9648` (portal) | `3×3` | Multiplicadores em wilds/grade + evento bônus localizado para BR | Deus Jaguar interativo integrado ao tema maia/asteca |
| 16 | Pragmatic | [`gates-of-olympus`](./pragmatic-play/gates-of-olympus/briefing/01-visual-reference.md) | Web (`4` slices) | Live (`07/12/2026`) | `html5-ratio` paisagem `[INFERIDO]` | `6×5` (`30` pos., `Scatter Pays`) | Pagamento por quantidade (`8–30`), cascata (*Tumble*) e orbes até `500x` | Zeus flutuando à direita da grade `6×5` |
| 17 | Pragmatic | [`sweet-bonanza`](./pragmatic-play/sweet-bonanza/briefing/01-visual-reference.md) | Web (`4` slices) | Live (`07/12/2026`) | `html5-ratio` paisagem `[INFERIDO]` | `6×5` (`30` pos., `Scatter Pays`) | *Tumble* + doces/frutas sem linhas de pagamento + bombas `2x–100x` em FS | Sem personagem fixo (cenário Candy Land) |

## 2. Por Que Não Reutilizar Indiscriminadamente o Template `3-4-3` do Touro Obsidiana

A auditoria visual prova pelo menos **7 arquiteturas de cena distintas** entre os 17 títulos:
1. **`3-4-3` com mascote inferior (`Fortune Ox`)** vs **`3-4-3` com mascote superior (`Fortune Rabbit`, `Fortune Snake`)** — muda âncora do personagem, altura do telhado e regra de `Stacked Wild` ou `Prize Symbols`.
2. **`3×3` clássico (`Fortune Tiger`, `Fortune Mouse`, `Lucky Jaguar`)** — exige células maiores, apenas `5` linhas e troca de posição de mascote entre Main Game e Feature no `Fortune Mouse`.
3. **`3×3` + cilindro extra dedicado (`Fortune Dragon`, `Fortune Gems 2`)** — introduz zona separada (inferior no Dragon; 4º rolo direito no Fortune Gems 2) para multiplicadores independentes.
4. **`5×3` com pórtico / coleta (`Ganesha Gold`, `Pinata Wins`)** e **`5×4` / `4-5-5-5-4` em cascata (`Mahjong Ways 1 & 2`, `Wild Bandito`)** — requer barra superior progressiva de multiplicadores e peças douradas que viram Wild após colapso.
5. **`6×5 + rolo superior 4×1` com células de altura variável (`Lucky Neko`)** — demanda cálculo dinâmico de spans (`1x1..1x4`) e `Wilds-on-the-Way`.
6. **`6×5` paisagem `Scatter Pays` (`Gates of Olympus`, `Sweet Bonanza`)** — elimina completamente linhas de pagamento e adota contagem por ocorrência global na matriz de `30` células.

## 3. Prontidão para a Missão `14D`

- Cada título dispõe de `01-visual-reference.md` .. `07-license-provenance.md` (total: **119 briefings** verificados).
- Nenhum código ou ativo proprietário está rastreado no Git ou no bundle de `apps/player/`.
- O protótipo aprovado **Touro Obsidiana (`13D.3`)** permanece `100%` preservado.
