# Licença e Proveniência — Fortune Ox (`pgsoft/fortune-ox`)

> **Classificação de uso:** `ALL_RIGHTS_RESERVED_REFERENCE_ONLY` `[DOCUMENTADO — manifest]`
> **Política do projeto:** `LOCAL_ONLY = TRUE` · `REAL_MONEY_ENABLED = FALSE` · `REMOTE_PUBLICATION_ALLOWED = FALSE`

## 1. Proveniência do Documento Oficial
| Campo | Valor | Status |
|---|---|---|
| Título / Slug | `Fortune Ox` / `fortune-ox` | `[DOCUMENTADO — manifest]` |
| Provedor / Catálogo PG Soft | `Pocket Games Soft (PG SOFT™)` · ID `83` | `[DOCUMENTADO — p. 4, manifest]` |
| Certificador listado | `Gaming Associates` | `[DOCUMENTADO — p. 4]` |
| URL de origem | `https://www.pgsoft.com/uploads/Games/Pdf/Fortune_OxGameinformation_EN.pdf` | `[DOCUMENTADO — manifest]` |
| Arquivo local (ignorado no git) | `research/game-documentation/pgsoft/fortune-ox/source.pdf` (`21.300.857` bytes) | `[DOCUMENTADO — manifest]` |
| SHA-256 | `6ef4ecdeef37b4343649974bdc2b7dc6c1a6e362eac0532cdfaf278434e01bb9` | `[DOCUMENTADO — manifest]` |
| Versão / Data do documento | `Version 1.0 r923` · `Latest Update 08/07/2025` (`jsPDF 1.5.3`) | `[DOCUMENTADO — p. 2, manifest]` |
| Dimensão / Páginas do PDF | `843 x 595 pts (A4)` · `9` páginas (`9` PNGs renderizados) | `[DOCUMENTADO — manifest]` |
| Aviso de copyright | `© PG SOFT™. All Rights Reserved.` | `[DOCUMENTADO — p. 1, manifest]` |
| Contatos listados na capa | `asia@pgsoft.com` / `europe@pgsoft.com` · `www.pgsoft.com/games` | `[DOCUMENTADO — p. 1]` |
| Pacote promocional listado | `Promotion Pack.zip` (`LISTED_IN_PGSOFT_CATALOG_REFERENCE_ONLY`) | `[DOCUMENTADO — manifest]` |

## 2. Restrições de Propriedade Intelectual e Isolamento
- **Uso exclusivo de referência:** `[DOCUMENTADO — manifest]` Material proprietário para estudo visual e especificação técnica interna; proibida cópia, redistribuição ou uso de arte, áudio, marcas (`PG SOFT™`, `Fortune Ox`) ou código sem autorização escrita.
- **Isolamento do repositório e bundle (`tools-and-governance.md`):**
  - `.gitignore` bloqueia `source.pdf`, `pages/*.png` e `extracted-text.json`.
  - `apps/player/` **nunca** referencia, importa ou empacota conteúdo de `research/game-documentation/`.
  - `CATALOG_V1` e `PRESENTATION_V1` permanecem congelados (`FROZEN`) `[DOCUMENTADO — manifest]`.
- **Runtimes e pacotes externos:**
  - `EsotericSoftware/spine-runtimes` permanece **`LICENSE_BLOCKED`**; rigs próprios no CORE_ZERO devem utilizar `PixiJS v8` (`MIT`) ou SVG/WebP transformáveis sem runtime Spine `[DOCUMENTADO — tools-and-governance]`.
  - Nenhum arquivo de `Promotion Pack.zip` foi baixado, aberto ou executado `[DOCUMENTADO — manifest, tools-and-governance]`.

## 3. Registro de Leitura Integral e Cadeia de Evidências
- Todas as **9 páginas** (`page-1.png` a `page-9.png`) e `extracted-text.json` foram examinadas visualmente antes da criação dos documentos `01` a `07`.
- Especificações (RTP `96.75%`, grade `3-4-3`, `10` linhas, payouts `3` a `200`, `Respin Until Win`, resolução `1080x2340`) refletem exatamente o conteúdo observado; itens não presentes no PDF estão marcados como `[NÃO DOCUMENTADO]` ou `[INFERIDO]`.
- Futura fase `14D` utilizará apenas cenários sintéticos com resultado neutro e controles simples `[DOCUMENTADO — tools-and-governance]`.
