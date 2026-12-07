# Auditoria Oficial de Promotion Packs — PG Soft (`/download/`)

## 1. Fonte Inspecionada
- **URL oficial:** `https://www.pgsoft.com/download/`
- **Arquivo local (gitignored):** `research/game-documentation/pgsoft/catalog-download.html` (`63.805` bytes, SHA-256 verificado em `LIBRARY-MANIFEST.json`)
- **Título observado:** `PG Document Download | Pocket Games Soft | Difference Makes The Difference`

## 2. Conteúdo Disponível no Catálogo Público
- **Game Resources Download:** PDFs oficiais *Game Information* (`EN` e `CN`), listas de jogos (*Video Slot* e *Table Game*).
- **Game Marketing / Promotion Packs:** Pacotes `.zip` por título destinados a parceiros/operadores autorizados (logotipos, banners, screenshots promocionais e material de marketing).
- **Company Logotype:** Identidade corporativa oficial da Pocket Games Soft (`© PG SOFT™`).

## 3. Cláusulas Legais Observadas nos Documentos Oficiais
Nos rodapés e capas dos 12 PDFs PG Soft inspecionados consta expressamente:
> `© PG SOFT™. All Rights Reserved.`
> `This document along with all other promotional assets can be found at www.pgsoft.com/games.`

## 4. Parecer de Uso no CORE_ZERO (`LICENSE_BLOCKED`)
- **Disponibilidade pública ≠ licença open source:** A disponibilização de PDFs e Promotion Packs no portal público destina-se à divulgação comercial por operadores licenciados e consulta informativa. Não há concessão pública de licença permissiva (MIT/CC-BY/Apache) para redistribuição de sprites, mascotes, fontes estilizadas, logos ou áudio em código de terceiros.
- **Regra aplicada neste repositório:**
  1. Os 12 PDFs PG Soft e o catálogo HTML permanecem apenas na biblioteca documental local (`research/game-documentation/`, binários ignorados no `.gitignore`) para **referência estrutural e composicional**.
  2. **Zero reutilização direta:** Nenhum asset, mascote, logotipo, marca registrada ou textura proprietária da PG Soft entra no bundle (`apps/player/public/`) ou na interface executável.
  3. Toda execução no `CORE_ZERO` utiliza **arte autoral 100% original** e nomes/temas distintos (`Guardião Lince Esmeralda`, `Touro Obsidiana`, `Lebre de Jade`, `Armino Dourado`, `Dragão de Jade`).
