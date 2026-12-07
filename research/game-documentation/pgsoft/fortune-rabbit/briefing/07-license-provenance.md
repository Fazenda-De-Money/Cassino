# Licença e Proveniência — Fortune Rabbit (`pgsoft/fortune-rabbit`)

> **Classificação de uso:** `ALL_RIGHTS_RESERVED_REFERENCE_ONLY` `[DOCUMENTADO — manifest]`
> **Política do projeto:** `LOCAL_ONLY = TRUE` · `REAL_MONEY_ENABLED = FALSE` · `REMOTE_PUBLICATION_ALLOWED = FALSE`

## 1. Proveniência do Documento Oficial
| Campo | Valor | Status |
|---|---|---|
| Título / Slug | `Fortune Rabbit` / `fortune-rabbit` | `[DOCUMENTADO — manifest]` |
| Provedor / Catálogo PG Soft | `Pocket Games Soft (PG SOFT™)` · ID `129` | `[DOCUMENTADO — p. 4, manifest]` |
| Certificador listado | `Gaming Associates` | `[DOCUMENTADO — p. 4]` |
| URL de origem | `https://www.pgsoft.com/uploads/Games/Pdf/Fortune_Rabbit_Gameinformation_EN.pdf` | `[DOCUMENTADO — manifest]` |
| Arquivo local (ignorado no git) | `research/game-documentation/pgsoft/fortune-rabbit/source.pdf` (`23.147.594` bytes) | `[DOCUMENTADO — manifest]` |
| SHA-256 | `0b4189bf91a61e77347fb186d9bc31f906ec4b9cd1d7dca2ad783bdda087c854` | `[DOCUMENTADO — manifest]` |
| Versão / Data do documento | `Version 1.0.r3` (p. 2–3) / `1.0` (manifest) · `08/07/2025` (`jsPDF 1.5.3`) | `[DOCUMENTADO — p. 2, manifest]` |
| Dimensão / Páginas do PDF | `843 x 595 pts (A4)` · `9` páginas (`9` PNGs renderizados) | `[DOCUMENTADO — manifest]` |
| Aviso de copyright | `© PG SOFT™. All Rights Reserved.` | `[DOCUMENTADO — p. 1, manifest]` |
| Contatos listados na capa | `asia@pgsoft.com` / `europe@pgsoft.com` · `www.pgsoft.com/games` | `[DOCUMENTADO — p. 1]` |
| Pacote promocional listado | `Promotion Pack.zip` (`LISTED_IN_PGSOFT_CATALOG_REFERENCE_ONLY`) | `[DOCUMENTADO — manifest]` |

## 2. Restrições de Propriedade Intelectual e Isolamento
- **Uso exclusivo de referência:** `[DOCUMENTADO — manifest]` Documento proprietário oficial para análise interna; é vedado copiar, redistribuir ou reutilizar sprites, ilustrações, marcas (`PG SOFT™`, `Fortune Rabbit`), áudio ou código sem licença escrita expressa.
- **Isolamento do repositório e bundle (`tools-and-governance.md`):**
  - `.gitignore` bloqueia `source.pdf`, `pages/*.png` e `extracted-text.json`.
  - `apps/player/` **nunca** importa, referencia ou empacota ativos de `research/game-documentation/`.
  - `CATALOG_V1` e `PRESENTATION_V1` permanecem congelados (`FROZEN`) `[DOCUMENTADO — manifest]`.
- **Runtimes e pacotes externos:**
  - `EsotericSoftware/spine-runtimes` é **`LICENSE_BLOCKED`**; qualquer animação de mascote em protótipo autoral deve usar camadas `PixiJS v8` (`MIT`) ou SVG/WebP sem runtime Spine `[DOCUMENTADO — tools-and-governance]`.
  - Nenhum conteúdo de `Promotion Pack.zip` foi baixado, extraído ou executado `[DOCUMENTADO — manifest, tools-and-governance]`.

## 3. Registro de Leitura Integral e Cadeia de Evidências
- Todas as **9 páginas** (`page-1.png` a `page-9.png`) e `extracted-text.json` foram lidas visualmente antes da produção dos arquivos `01` a `07`.
- Fatos oficiais (RTP `96.75%`, grade `3-4-3`, `10` linhas, `Prize Symbols` `0.5x–500x`, regra `5 to win`, `8 Fortune Spins`, resolução `1080x2340`) refletem exatamente o PDF; dados ausentes estão marcados como `[NÃO DOCUMENTADO]` ou `[INFERIDO]`.
- Futura fase `14D` usará somente cenários sintéticos com resultado neutro e controles simples `[DOCUMENTADO — tools-and-governance]`.
