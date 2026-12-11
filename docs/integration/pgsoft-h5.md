# Integração PG Soft H5 — títulos originais no player

## 1. Contexto

Os três repositórios de referência (`gcodeer/PGSoft`, `roofzera22/Api-PGSOFT`,
`ObataTechSolucoes/API-PgSoft`) trazem os builds H5 **originais** da PG Soft —
gráficos, sons e mascotes da fornecedora — mas o jogo "bloqueia" quando hospedado
fora do par (build + API de sessão/spin) que ele espera: o H5 chama, no mesmo
origin, `/web-api/auth/session/v2/verifySession`, `/game-api/<slug>/v2/Spin` e
`socket.io`. Copiar só os assets deixa o jogo parado no splash.

O Terminal 05 já tinha a réplica clean-room do Fortune Tiger em Pixi
(`PR-T05-002`). Esta entrega entra por outro lado: o **pacote original
completo**, jogável dentro do player.

## 2. Arquitetura

```
apps/player (:3002)                     services/pgsoft-h5 (:80 http / :3443 https)
├── /jogos/pg        vitrine (10 capas) ├── Express + Socket.io (API do John)
├── /jogos/pg/[id]   iframe ───────────────►  ├── /<gameId>/index.html?t=<token>  (H5 original)
└── /api/pg/launch  liga PAM → token      │   ├── /api/v1/game_launch            (MySQL pgsoft)
                                           │   ├── /web-api/… /game-api/…        (sessão + spin)
                                           │   └── /gold_api/*                   (callback do agente)
                                           └── MySQL `pgsoft` + Redis
```

- `services/pgsoft-h5/` é uma cópia fiel do `roofzera22/Api-PGSOFT` (mesma stack
  Express + MySQL + Redis + Socket.io), com os 10 jogos H5 em `src/public/`.
  Diferenças: `PORT=80` (o shell H5 assume host **sem porta** nos params
  `or`/`api` — com porta ou IP ele monta URL inválida e trava em retry),
  HTTPS em `3443` (era `443`), nome do pacote
  `@core-zero/pgsoft-h5`, rotas `/gold_api/user_balance` e `/gold_api/game_callback`
  (o callback do agente aponta para o próprio serviço) e `io.attach(httserver)`
  para o Socket.io atender também o HTTP.
- O player **não** herda o CSP restrito dentro do iframe: cada documento traz o
  próprio CSP (o serviço manda o seu). O CSP do player ganhou
  `frame-src 'self' http://localhost` para permitir o frame.
- A rota `/api/pg/launch` descarta os params `or`/`api` da `launch_url`: o
  build os decodera por uma tabela de strings que só acerta em
  `m.pgsoft.com` (fora do ar) — sem params o jogo usa a própria origin.
- `/api/pg/launch` (route handler): exige sessão PAM quando existe
  (`requireAuthenticatedPlayer`) e usa o `actor.id` como `user_code` no serviço;
  sem sessão, usa `visitante-pgsoft`. Devolve a `launch_url` com o host trocado
  para o serviço local.
- Capas dos jogos: um JPG por título em `apps/player/public/art/pg/<gameId>.jpg`
  (extraído do próprio build H5).

## 3. Os 10 títulos

| `gameCode` | pasta H5 | Nome |
| --- | --- | --- |
| `fortune-tiger` | `126` | Fortune Tiger |
| `fortune-ox` | `98` | Fortune Ox |
| `fortune-mouse` | `68` | Fortune Mouse |
| `fortune-dragon` | `1695365` | Fortune Dragon |
| `fortune-rabbit` | `1543462` | Fortune Rabbit |
| `double-fortune` | `48` | Double Fortune |
| `bikini-paradise` | `69` | Bikini Paradise |
| `jungle-delight` | `40` | Jungle Delight |
| `ganesha-gold` | `42` | Ganesha Gold |
| `dragon-tiger-luck` | `63` | Dragon Tiger Luck |

Fonte: `apps/player/src/config/pgsoft-games.ts`.

## 4. Como rodar

O `.env` do serviço não vai para o git (`.gitignore` da casa); crie
`services/pgsoft-h5/.env` com:

```ini
AMBIENTE=DEV
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USERNAME=pgsoft
DB_PASSWORD=minhasenhapg
DB_NAME=pgsoft
PORT=80
API_SECRET=169a01c91744946f7cb356577200b789
REDIS_HOST=127.0.0.1
REDIS_PORT=6379
```

```bash
# serviços de dados (uma vez)
service mysql start && service redis-server start
mysql -uroot -e "CREATE DATABASE IF NOT EXISTS pgsoft CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS 'pgsoft'@'localhost' IDENTIFIED BY 'minhasenhapg';
CREATE USER IF NOT EXISTS 'pgsoft'@'127.0.0.1' IDENTIFIED BY 'minhasenhapg';
GRANT ALL PRIVILEGES ON pgsoft.* TO 'pgsoft'@'localhost';
GRANT ALL PRIVILEGES ON pgsoft.* TO 'pgsoft'@'127.0.0.1';
FLUSH PRIVILEGES;"
mysql -upgsoft -pminhasenhapg pgsoft < services/pgsoft-h5/apidb.sql
mysql -upgsoft -pminhasenhapg pgsoft < services/pgsoft-h5/seed.sql
# (o dump é MariaDB; os 11 defaults de `longtext` já estão no `apidb.sql`
#  reescritos como expression default — sem parênteses o MySQL 8 reclama
#  "BLOB/TEXT column can't have a default value")
# (o `seed.sql` traz o agente `demo-token`/`demo-secret`: o dump do John só
#  tem esquema, e sem o agente o `game_launch` devolve "Agent Token não
#  cadastrado")

cd services/pgsoft-h5 && npm install && npm run dev   # :80
cd apps/player      && npm install && npm run dev     # :3002
```

Abrir `http://127.0.0.1:3002/jogos/pg` e escolher um título.

## 5. Ressalvas honestas

- O saldo é reposto em `PG_SOFT_LAUNCH_BALANCE` (padrão 1000) a cada
  lançamento de jogo — comportamento do `game_launch` original.
- Quatro assets do build do Fortune Tiger não existiam no repositório de origem
  (`126/dc7cba6b6d.d5fe1.json`, `126/b9f902e7fc.f9513.jpg`,
  `shared/3c4695a542/f5ce90cc6f.b6d8e.json`, `shared/3c4695a542/f58e35632e.dc922.png`):
  dois foram copiados do build da Obata (hashes idênticos) e dois criados como
  cópia dos vizinhos. Sem isso o jogo aborta com "Error loading game".
- `m.pgsoft.com` (host original dos builds) está fora do ar; nada depende mais dele.
- O login do painel/serviço de agentes é o `demo-token`/`demo-secret`, que o
  `seed.sql` grava no banco (o dump do John só traz esquema); em produção isso
  vira env (`PG_SOFT_AGENT_TOKEN`, `PG_SOFT_SECRET_KEY`).
- Nesta VM (sem GPU) o motor H5 satura um core; em hardware normal o jogo roda
  liso — a réplica clean-room do T05 continua existindo para os palcos Pixi.
- **VM nova (10/dez) — três armadilhas já pagas:**
  1. O `next dev` do **Turbopack** quebrou no loader do postcss ("Node.js
     subprocess crashed … deadline has elapsed") e toda página do player volta
     500. Com `npm run dev -- --webpack` o mesmo código renderiza. Causa ainda
     não diagnosticada; o `next build` de produção também ainda não foi
     re-verificado nesta VM.
  2. O react-refresh do **webpack** precisa de `'unsafe-eval'` no CSP, senão a
     página hydration-morta fica presa em "Abrindo … o motor PG Soft…". O CSP
     do player só ganha isso em `NODE_ENV=development`; o de produção é o de
     sempre.
  3. O `npm install` do player num diretório de bind mount para em
     `vendor/core-zero-consumer-lab-0.2.0.tgz` se o `vendor/` não for copiado
     junto com o `package.json` — copie os dois.
## 6. Deploy no CAIS (público)

Os dez títulos ficam jogáveis na máquina do dono por dois apps no cais
(`https://cais.in100tiva.com`), ambos partindo deste repositório:

| App               | Origem                                              | Domínio público                       |
| ----------------- | --------------------------------------------------- | ------------------------------------- |
| `pgsoft-h5`       | `base_directory=services/pgsoft-h5` (Dockerfile próprio) | `pgsoft-h5.apps.in100tiva.com`   |
| `esmeralda-player`| `base_directory=apps/player` (`git_ref=main`)       | `esmeralda-player.apps.in100tiva.com` |

- **Imagem do serviço:** `services/pgsoft-h5/Dockerfile` (multi-stage, sem root).
  O `tsc` compila os módulos `.ts` de `src/jsons` (tabelas de spin), mas não
  copia `src/public` (builds H5); o Dockerfile copia o public após o build. O
  puppeteer não é usado em runtime (`PUPPETEER_SKIP_DOWNLOAD=1`); o bcrypt
  compila de fonte no node 24 — toolchain só na etapa de build.
- **Banco:** MySQL gerenciado do cais (`cais-db-pgsoft`, usuário `app`,
  MySQL 8.4). O esquema vem do `apidb.sql` (versão MySQL 8) e o agente demo do
  `seed.sql` (`demo-token`/`demo-secret`), aplicados pelo `query_database` do
  cais após o deploy.
- **Ligação app↔banco:** o *wire* do cais grava `DATABASE_URL`
  (`mysql://app:…@cais-db-pgsoft:3306/pgsoft`) no app e conecta os dois na rede
  do projeto; `src/database/index.ts` prefere `DATABASE_URL` e mantém o fallback
  `DB_HOST`/`DB_USERNAME`/`DB_PASSWORD`/`DB_NAME` da VM local.
- **`callbackurl`:** o seed usa `http://localhost/` (a VM roda o serviço em
  :80). No cais o container escuta em `PORT=3000`, então depois do seed:
  `UPDATE agents SET callbackurl = 'http://localhost:3000/' WHERE id = 1;`
  (o callback é feito pelo próprio serviço, de dentro do container).
- **Saúde:** `health_path=/status` no app (`{"status":"operational"}`).
- **Player:** `PG_SOFT_H5_URL=https://pgsoft-h5.apps.in100tiva.com` — o CSP
  (`frame-src`) e a chamada de `game_launch` derivam dessa env; sem ela o
  player fica em `localhost` e devolve `SERVICO_PGSOFT_INDISPONIVEL` (era o
  erro público antes do serviço existir). O iframe do H5 funciona porque o
  proxy do cais atende WebSocket (socket.io) e o domínio não tem porta.
- **CSP do player é gravado no build** (`routes-manifest`): o `frame-src` derivado
  de `PG_SOFT_H5_URL` só acerta se a variável também estiver em `build_env` do
  app — o Dockerfile do player consome a build_env via `--mount=type=secret,id=env`
  (padrão do cais). Sem isso o iframe do jogo volta bloqueado com o CSP de
  `localhost`, mesmo com o serviço no ar (a env de runtime segue valendo para a
  rota `/api/pg/launch`).
- **Splash parado no browser headed da VM (11/dez):** com o Chromium headed do
  Colab (VNC, sem GPU) o shell H5 para no splash sem nunca buscar o config; o
  MESMO page em headless busca `126/8270b42ff8.8314f.json` + assets e completa o
  boot (com e sem `btt=1`). O gate não é o parâmetro nem o servidor — o log de
  requests do serviço é idêntico nos dois casos — é o renderer headed do Colab
  ("nesta VM o motor H5 satura um core", já dito acima). No PC do dono, com GPU
  real, o jogo completa. Correções que saíram do mesmo diagnóstico:
  `Service-Worker-Allowed: /` no `sw.js` (sem o header o registro do SW do shell
  era rejeitado e o console acusava scope), `pingTimeout: 60000` no socket.io
  (o proxy do CAIS derrubava o socket a cada ~15-20 s com "ping timeout") e log
  de requests no serviço (`REQ <status> <método> <url>`), porque o shell H5 não
  loga nada e sem ele o boot é invisível.
