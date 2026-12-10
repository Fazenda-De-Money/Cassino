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
DB_PASSWORD=<definir-via-cofre — valor histórico tratado como comprometido>
DB_NAME=pgsoft
PORT=80
API_SECRET=<definir-via-cofre — valor histórico tratado como comprometido>
REDIS_HOST=127.0.0.1
REDIS_PORT=6379
```

```bash
# serviços de dados (uma vez)
service mysql start && service redis-server start
mysql -uroot -e "CREATE DATABASE pgsoft …" && mysql -upgsoft -p<DB_PASSWORD> pgsoft < services/pgsoft-h5/apidb.sql
# (o dump é MariaDB: os defaults de `longtext` foram reescritos como expression
#  default para o MySQL 8 aceitar — ver histórico da sessão)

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
- O login do painel/serviço de agentes é o `demo-token`/`demo-secret` seedado no
  banco; em produção isso vira env (`PG_SOFT_AGENT_TOKEN`, `PG_SOFT_SECRET_KEY`).
- Nesta VM (sem GPU) o motor H5 satura um core; em hardware normal o jogo roda
  liso — a réplica clean-room do T05 continua existindo para os palcos Pixi.