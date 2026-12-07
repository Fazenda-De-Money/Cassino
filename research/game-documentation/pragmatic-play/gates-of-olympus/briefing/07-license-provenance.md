# 07 — Licença e Proveniência: Gates of Olympus™

## 1. Registro Completo da Fonte Oficial
| Atributo | Valor Registrado | Fonte |
| :--- | :--- | :--- |
| `slug` | `gates-of-olympus` | `library-manifest.json` `[DOCUMENTADO — web]` |
| `title` | `Gates of Olympus` | `library-manifest.json` `[DOCUMENTADO — web]` |
| `provider` | `pragmatic-play` | `library-manifest.json` `[DOCUMENTADO — web]` |
| `source_type` | `official_web_page` (`LIVE_WEB_PAGE`) | `library-manifest.json` `[DOCUMENTADO — web]` |
| `source_url` / `final_url` | `https://www.pragmaticplay.com/pt/jogos/gates-of-olympus/` | `library-manifest.json` `[DOCUMENTADO — web]` |
| `source_origin` | `playwright_chromium_capture` | `library-manifest.json` `[DOCUMENTADO — web]` |
| `local_path` | `research/game-documentation/pragmatic-play/gates-of-olympus/web-capture` | `library-manifest.json` `[DOCUMENTADO — web]` |
| `http_status` | `200` | `library-manifest.json` `[DOCUMENTADO — web]` |
| `size_bytes` / `html_bytes` | `134811` bytes | `library-manifest.json` / `metadata.json` `[DOCUMENTADO — web]` |
| `sha256` / `html_sha256` | `f6f4f3bf6d61eb381bd9a14ffd936f5c2d0daba248d8a0ef25b69f6faceb2b68` | `library-manifest.json` / `metadata.json` `[DOCUMENTADO — web]` |
| `integrity_status` | `VERIFIED_WEB_CAPTURE` | `library-manifest.json` `[DOCUMENTADO — web]` |
| `document_date` / `last_modified` | `2026-12-07` / `Mon, 07 Dec 2026 12:01:22 GMT` | `library-manifest.json` / `metadata.json` `[DOCUMENTADO — web]` |
| `rendered_pages_count` | `4` (`slice-desktop-01/02` `1440×1863`; `slice-mobile-01/02` `390×2311`) | `library-manifest.json` / `metadata.json` `[DOCUMENTADO — web]` |
| `gameSymbol` (iframe demo) | `vs20olympgate` (`demogamesfree.pragmaticplay.net`) | `rendered.html` `[DOCUMENTADO — web]` |

## 2. Titularidade, Direitos Autorais e Selos
- **Copyright oficial:** `© 2015 – 2026. Todos os direitos reservados à Pragmatic Play, um investimento Veridian (Gibraltar) Limited. Todo e qualquer conteúdo incluído neste website ou incorporado por referência está protegido pelas leis de direitos de autor internacionais.` `[DOCUMENTADO — web]`.
- **Status de licença:** `ALL_RIGHTS_RESERVED_REFERENCE_ONLY` `[DOCUMENTADO — web]`.
- **Selos institucionais no rodapé:** `18+`, `GAMECHECK`, `Gambling Division HM Government of Gibraltar` `[DOCUMENTADO — web]`.
- **Aviso etário explícito:** `O conteúdo da Pragmatic Play é destinado a pessoas com 18 anos ou mais anos` `[DOCUMENTADO — web]`.
- **Links legais visíveis no rodapé:** `Termos de Utilização`, `Política de Privacidade`, `Política de Cookies` `[DOCUMENTADO — web]`.

## 3. Restrições de Reuso e Política CORE_ZERO
- **Política global da suíte:** `LOCAL_ONLY = true`, `REAL_MONEY_ENABLED = false`, `REMOTE_PUBLICATION_ALLOWED = false`, `CATALOG_V1 = FROZEN`, `PRESENTATION_V1 = FROZEN` `[DOCUMENTADO — web]` (`library-manifest.json`).
- **Proibições estritas:**
  - Nunca commitar ou redistribuir arquivos brutos capturados (`source.html`, `rendered.html`, PNGs) em repositórios públicos `[DOCUMENTADO — web]`.
  - Nunca empacotar mídia, logotipos, marcas registradas (`Gates of Olympus™`) ou código proprietário dentro de `apps/player/` `[DOCUMENTADO — web]`.
  - Nunca reutilizar artwork ou áudio proprietário sem licença expressa por escrito do titular `[DOCUMENTADO — web]`.
  - Nunca habilitar apostas em dinheiro real ou conectar o cliente local a endpoints externos de demo (`demogamesfree.pragmaticplay.net`) em runtime `[INFERIDO]`.
- **Finalidade permitida:** Referência técnica local para análise de layout, composição `6×5` Scatter Pays e criação de protótipos autorais independentes `[DOCUMENTADO — web]`.

## 4. Cadeia de Auditoria e Proveniência Local
- **Artefatos inspecionados em `2026-12-07`:**
  - `research/game-documentation/library-manifest.json` `[DOCUMENTADO — web]`.
  - `research/game-documentation/pragmatic-play/gates-of-olympus/web-capture/metadata.json` e `text.txt` `[DOCUMENTADO — web]`.
  - `research/game-documentation/pragmatic-play/gates-of-olympus/web-capture/rendered.html` (trecho do contêiner iframe) `[DOCUMENTADO — web]`.
  - Todas as 4 fatias visuais: `slice-desktop-01.png`, `slice-desktop-02.png`, `slice-mobile-01.png`, `slice-mobile-02.png` `[DOCUMENTADO — web]`.
- **Observação de integridade:** A captura reflete fielmente o estado inicial pré-confirmação etária da página pública em `/pt/`, registrando de forma transparente o que é visível no palco e o que permanece oculto sob o modal `18+` `[DOCUMENTADO — web]`.

## 5. Checklist de Conformidade Pré-Commit
- Verificar que todos os `7` arquivos em `briefing/` contenham apenas texto Markdown analítico sem assets binários importados `[INFERIDO]`.
- Confirmar ausência de código alterado em `apps/player/` ou `research/game-lab-13d3/` `[INFERIDO]`.
- Manter diferenciação explícita entre `[DOCUMENTADO — web]`, `[INFERIDO]` e `[NÃO DOCUMENTADO]` em futuras atualizações após captura interativa `[INFERIDO]`.
- Validar que o commit do diretório `briefing/` permaneça atômico e abaixo de `500` linhas totais `[INFERIDO]`.
- Confirmar correspondência exata do hash `f6f4f3bf6d61eb381bd9a14ffd936f5c2d0daba248d8a0ef25b69f6faceb2b68` entre `library-manifest.json` e `metadata.json` `[DOCUMENTADO — web]`.
- Preservar os créditos legais à Veridian (Gibraltar) Limited exclusivamente como registro documental nesta trilha de pesquisa `[DOCUMENTADO — web]`.
- Não derivar nomes comerciais, marcas (`Gates of Olympus™`) ou identidade visual protegida para telas finais voltadas ao usuário `[DOCUMENTADO — web]`.
