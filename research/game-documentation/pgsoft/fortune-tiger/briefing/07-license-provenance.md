# Licença e Proveniência — Fortune Tiger (`pgsoft/fortune-tiger`)

> **Classificação de uso:** `ALL_RIGHTS_RESERVED_REFERENCE_ONLY` `[DOCUMENTADO — manifest]`
> **Política do projeto:** `LOCAL_ONLY = TRUE` · `REAL_MONEY_ENABLED = FALSE` · `REMOTE_PUBLICATION_ALLOWED = FALSE`

## 1. Proveniência do Documento Oficial
| Campo | Valor | Status |
|---|---|---|
| Título / Slug | `Fortune Tiger` / `fortune-tiger` | `[DOCUMENTADO — manifest]` |
| Provedor / Catálogo PG Soft | `Pocket Games Soft (PG SOFT™)` · ID `110` | `[DOCUMENTADO — p. 4, manifest]` |
| Certificador listado | `Gaming Associates` | `[DOCUMENTADO — p. 4]` |
| URL de origem | `https://www.pgsoft.com/uploads/Games/Pdf/Fortune_Tiger_Gameinformation_EN.pdf` | `[DOCUMENTADO — manifest]` |
| Arquivo local (ignorado no git) | `research/game-documentation/pgsoft/fortune-tiger/source.pdf` (`22.181.231` bytes) | `[DOCUMENTADO — manifest]` |
| SHA-256 | `4f3f86db6d72b3b0691393b69e52004b2a2bf9863566a509298e8aede45e37da` | `[DOCUMENTADO — manifest]` |
| Versão / Data do documento | `Version 1.0 r5` · `Latest Update 08/07/2025` (`jsPDF 1.5.3`) | `[DOCUMENTADO — p. 2, manifest]` |
| Dimensão / Páginas do PDF | `843 x 595 pts (A4)` · `9` páginas (`9` PNGs renderizados) | `[DOCUMENTADO — manifest]` |
| Aviso de copyright | `© PG SOFT™. All Rights Reserved.` | `[DOCUMENTADO — p. 1, manifest]` |
| Contatos listados na capa | `asia@pgsoft.com` / `europe@pgsoft.com` · `www.pgsoft.com/games` | `[DOCUMENTADO — p. 1]` |
| Pacote promocional listado | `Promotion Packs.zip` (`LISTED_IN_PGSOFT_CATALOG_REFERENCE_ONLY`) | `[DOCUMENTADO — manifest]` |

## 2. Restrições de Propriedade Intelectual e Isolamento
- **Uso exclusivo de referência:** `[DOCUMENTADO — manifest]` Documento proprietário oficial para consulta técnica e visual interna; proibido copiar, redistribuir ou incorporar arte, áudio, fontes, logos (`PG SOFT™`, `Fortune Tiger`) ou código em qualquer produto sem autorização expressa por escrito.
- **Isolamento do repositório e bundle (`tools-and-governance.md`):**
  - `.gitignore` bloqueia `source.pdf`, `pages/*.png` e `extracted-text.json`.
  - `apps/player/` **nunca** deve importar, copiar ou referenciar arquivos de `research/game-documentation/`.
  - `CATALOG_V1` e `PRESENTATION_V1` permanecem congelados (`FROZEN`) durante a pesquisa `[DOCUMENTADO — manifest]`.
- **Ativos de terceiros e runtimes:**
  - `EsotericSoftware/spine-runtimes` é **`LICENSE_BLOCKED`** no CORE_ZERO; qualquer rig de personagem em protótipo próprio deve usar camadas SVG/WebP/PixiJS (`pixijs` v8 MIT) sem runtime Spine `[DOCUMENTADO — tools-and-governance]`.
  - Nenhum arquivo de `Promotion Packs.zip` foi baixado, extraído ou executado `[DOCUMENTADO — manifest, tools-and-governance]`.

## 3. Registro de Leitura Integral e Cadeia de Evidências
- Todas as **9 páginas** (`page-1.png` a `page-9.png`) e `extracted-text.json` foram inspecionadas diretamente antes da redação dos briefings `01` a `07`.
- Fatos numéricos (RTP `96.81%`, grid `3x3`, `5` linhas, payouts `3` a `250`, resolução `1080x2340`) derivam diretamente das páginas `1–9`; lacunas como hexadecimais exatos e curvas de animação foram marcadas como `[NÃO DOCUMENTADO]` ou `[INFERIDO]`.
- Regras futuras de prototipagem (`14D`) limitam-se a cenários sintéticos com resultado neutro, sem apostas reais e sem autoplay `[DOCUMENTADO — tools-and-governance]`.
