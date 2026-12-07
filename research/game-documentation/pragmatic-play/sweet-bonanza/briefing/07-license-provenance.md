# 07 — Licença e Proveniência: Sweet Bonanza®

## 1. Registro Completo da Fonte Oficial
| Atributo | Valor Registrado | Fonte |
| :--- | :--- | :--- |
| `slug` | `sweet-bonanza` | `library-manifest.json` `[DOCUMENTADO — web]` |
| `title` | `Sweet Bonanza` | `library-manifest.json` `[DOCUMENTADO — web]` |
| `provider` | `pragmatic-play` | `library-manifest.json` `[DOCUMENTADO — web]` |
| `source_type` | `official_web_page` (`LIVE_WEB_PAGE`) | `library-manifest.json` `[DOCUMENTADO — web]` |
| `source_url` / `final_url` | `https://www.pragmaticplay.com/br/jogos/sweet-bonanza/` | `library-manifest.json` `[DOCUMENTADO — web]` |
| `source_origin` | `playwright_chromium_capture` | `library-manifest.json` `[DOCUMENTADO — web]` |
| `local_path` | `research/game-documentation/pragmatic-play/sweet-bonanza/web-capture` | `library-manifest.json` `[DOCUMENTADO — web]` |
| `http_status` | `200` | `library-manifest.json` `[DOCUMENTADO — web]` |
| `size_bytes` / `html_bytes` | `137217` bytes | `library-manifest.json` / `metadata.json` `[DOCUMENTADO — web]` |
| `sha256` / `html_sha256` | `28b94bd0059d954bdd63bbc0dc8b47ce8110605513572b2c1ee39e651ee9bbe8` | `library-manifest.json` / `metadata.json` `[DOCUMENTADO — web]` |
| `integrity_status` | `VERIFIED_WEB_CAPTURE` | `library-manifest.json` `[DOCUMENTADO — web]` |
| `document_date` / `last_modified` | `2026-12-07` / `Mon, 07 Dec 2026 12:01:50 GMT` | `library-manifest.json` / `metadata.json` `[DOCUMENTADO — web]` |
| `rendered_pages_count` | `4` (`slice-desktop-01/02` `1440×1842`; `slice-mobile-01/02` `390×2357`) | `library-manifest.json` / `metadata.json` `[DOCUMENTADO — web]` |
| `gameSymbol` (iframe demo) | `vs20fruitsw` (`demogamesfree.pragmaticplay.net`) | `rendered.html` `[DOCUMENTADO — web]` |

## 2. Titularidade, Direitos Autorais e Selos
- **Copyright oficial:** `© 2015 – 2026. Todos os direitos reservados à Pragmatic Play, um investimento da Veridian (Gibraltar) Limited. Todo e qualquer conteúdo incluído neste site ou incorporado por referência está protegido por leis internacionais de direitos autorais.` `[DOCUMENTADO — web]`.
- **Status de licença:** `ALL_RIGHTS_RESERVED_REFERENCE_ONLY` `[DOCUMENTADO — web]`.
- **Selos institucionais no rodapé:** `18+`, `GAMECHECK`, `Gambling Division HM Government of Gibraltar` `[DOCUMENTADO — web]`.
- **Aviso etário explícito:** `O conteúdo da Pragmatic Play é destinado a pessoas maiores de 18 anos` `[DOCUMENTADO — web]`.
- **Links legais no rodapé:** `Política de Cookies`, `Política de Privacidade`, `Termos de Uso` `[DOCUMENTADO — web]`.

## 3. Restrições de Reuso e Política CORE_ZERO
- **Política global da suíte:** `LOCAL_ONLY = true`, `REAL_MONEY_ENABLED = false`, `REMOTE_PUBLICATION_ALLOWED = false`, `CATALOG_V1 = FROZEN`, `PRESENTATION_V1 = FROZEN` `[DOCUMENTADO — web]` (`library-manifest.json`).
- **Proibições estritas:**
  - Nunca commitar ou redistribuir arquivos brutos capturados (`source.html`, `rendered.html`, PNGs) em repositórios públicos `[DOCUMENTADO — web]`.
  - Nunca empacotar mídia, logotipos, marcas registradas (`Sweet Bonanza®`) ou código proprietário dentro de `apps/player/` `[DOCUMENTADO — web]`.
  - Nunca reutilizar artwork ou áudio proprietário sem autorização expressa por escrito `[DOCUMENTADO — web]`.
  - Nunca habilitar apostas em dinheiro real ou conectar o cliente local a endpoints externos de demo (`demogamesfree.pragmaticplay.net`) em runtime `[INFERIDO]`.
- **Finalidade permitida:** Referência técnica local para análise de layout, composição `6×5` em cascata e desenvolvimento de protótipo autoral independente `[DOCUMENTADO — web]`.

## 4. Cadeia de Auditoria e Proveniência Local
- **Artefatos inspecionados em `2026-12-07`:**
  - `research/game-documentation/library-manifest.json` `[DOCUMENTADO — web]`.
  - `research/game-documentation/pragmatic-play/sweet-bonanza/web-capture/metadata.json` e `text.txt` `[DOCUMENTADO — web]`.
  - `research/game-documentation/pragmatic-play/sweet-bonanza/web-capture/rendered.html` (trecho do contêiner iframe) `[DOCUMENTADO — web]`.
  - Todas as 4 fatias visuais: `slice-desktop-01.png`, `slice-desktop-02.png`, `slice-mobile-01.png`, `slice-mobile-02.png` `[DOCUMENTADO — web]`.
- **Observação de integridade:** A captura desktop mostra o iframe ainda escuro pré-pintura sob o modal `18+`, enquanto a captura mobile registra a tela splash `SWEET BONANZA` com as linhas `1–3` da matriz `6×5` visíveis `[DOCUMENTADO — web]`.

## 5. Checklist de Conformidade Pré-Commit
- Verificar que todos os `7` arquivos em `briefing/` contenham apenas texto Markdown analítico sem assets binários importados `[INFERIDO]`.
- Confirmar ausência de código alterado em `apps/player/` ou `research/game-lab-13d3/` `[INFERIDO]`.
- Confirmar correspondência exata do hash `28b94bd0059d954bdd63bbc0dc8b47ce8110605513572b2c1ee39e651ee9bbe8` entre `library-manifest.json` e `metadata.json` `[DOCUMENTADO — web]`.
- Validar que o commit do diretório `briefing/` permaneça atômico e abaixo de `500` linhas totais `[INFERIDO]`.
