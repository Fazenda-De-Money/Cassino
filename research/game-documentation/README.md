# Biblioteca Documental Oficial de Jogos — CORE_ZERO (Missão 14D.1)

Esta pasta organiza a documentação oficial pública coletada para fundamentar especificações técnicas, arquiteturais e de acessibilidade antes de qualquer implementação visual no `CORE_ZERO`.

## Estrutura Local
- `LIBRARY-MANIFEST.json`: Manifesto único com URL de origem, método de aquisição, `http_status`, integridade (`VALID_PDF`), bytes, SHA-256, quantidade de páginas, versão, data, copyright e status `LICENSE_BLOCKED` de todas as 18 fontes (14 PDFs + 4 páginas HTML).
- `pgsoft/`: 12 títulos PG Soft (com `source.pdf`, `extracted-text.txt` e `raw-pages/page-*.png` gerados localmente e ignorados no `.gitignore`) + `PROMOTION-PACKS-AUDIT.md` + 7 documentos Markdown auditados por jogo.
- `tada/`: 2 PDFs oficiais (`fortune-gems-2`, `lucky-jaguar-500`) + 1 artigo oficial (`lucky-jaguar`) e 7 documentos Markdown por jogo.
- `pragmatic-play/`: 2 páginas oficiais (`gates-of-olympus`, `sweet-bonanza`) e 7 documentos Markdown por jogo.

## Briefings Obrigatórios por Título (17 Títulos)
Cada pasta de jogo contém:
1. `01-visual-reference.md`
2. `02-scene-composition.md` (com diagrama composicional próprio)
3. `03-asset-inventory.md`
4. `04-animation-spec.md`
5. `05-responsive-layout.md`
6. `06-accessibility.md`
7. `07-license-provenance.md`

## Regras de Segurança & Licenciamento
- **Nenhum PDF binário, HTML bruto ou asset proprietário entra no bundle de produção (`apps/player/`).**
- Todas as fontes externas possuem status **`LICENSE_BLOCKED`** e servem apenas como referência estrutural documentada (`[DOCUMENTADO]` vs `[INFERIDO]`).
- Toda implementação no `CORE_ZERO` é construída em modo `LOCAL_ONLY`, `REAL_MONEY_ENABLED = FALSE`, sem autoplay e com créditos fictícios `FCRED`.
