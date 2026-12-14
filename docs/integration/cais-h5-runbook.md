# RUNBOOK — Cassino Esmeralda Bet no CAIS (jogos PG Soft jogáveis)

Escrito em 11/dez/2026, depois de 3 dias de caçada. Serve para: (1) o dono operar
sozinho, (2) qualquer IA (ou eu, em sessão nova) refazer/verificar tudo sem
adivinhar. Tudo que está aqui foi rodado e conferido nesta máquina.

Cópia viva fora do repo: `estudo/RUNBOOK-cassino-cais.md` (pasta de trabalho no
Drive). As diferenças entre as duas são só de caminho: aqui os comandos são
relativos à raiz do repo (`scripts/probe-h5.js`), lá são absolutos.

---

## 1. Estado da união (o que existe hoje)

| Coisa            | Onde                                                          | Como provar                                        |
| ---------------- | ------------------------------------------------------------- | -------------------------------------------------- |
| Jogos PG Soft (10 títulos H5 originais) | app `pgsoft-h5` no cais → `https://pgsoft-h5.apps.in100tiva.com` | `curl https://pgsoft-h5.apps.in100tiva.com/status` → `{"status":"operational"}` |
| Cassino (player Esmeralda Bet) | app `esmeralda-player` no cais → `https://esmeralda-player.apps.in100tiva.com` | `/jogos/pg` → 200; vitrine com os 10 jogos |
| Banco do jogo    | MySQL gerenciado `cais-db-pgsoft` (14 tabelas, agente `demo`) | `SELECT count(*) FROM users` via `/api/databases/3/query` |
| PAM (login/contas) | app `core-zero-pam-staging` (env 1, rede do player)           | login e cadastro funcionando                       |
| Repo             | `github.com/Fazenda-De-Money/Cassino`, branch `main` = `feat/cais-pgsoft-h5-deploy` (ff) | commits da deploy até `314471c6`+            |
| Conta de teste   | `teste-cais@lab.igaming.test` / `TesteCais#2026!`             | "Conta criada" + sessão logada (perfil "TC")       |
| Tokens           | cofre `kh` — aliases `github` (PAT do GitHub, 90 dias), `cais` (token admin do cais, `cais_tk_…`, criado 11/dez) e `teste-colab`. A cópia selada vive em `kimi-hybrid/cofre/` no Drive | `kh list` mostra os aliases. A API do cais aceita `Authorization: Bearer <token>` (`X-Cais-Token` devolve 401). `cais-deploy` segue sem alias — o admin cobre. O disco local `~/.config/core-zero/` foi perdido de vez |
| Worktree         | `/content/estudo/fazenda-cassino` (Drive, em `main`); `/tmp/cassino-deploy` (efêmero) | — |

**A URL do jogo com sessão** (token do usuário `teste-cais`; serve para testar):
`https://pgsoft-h5.apps.in100tiva.com/126/index.html?operator_token=Zm9saWFiZXQ=&btt=1&t=f29f8e49-0839-4b90-99ab-b7423159f90d`

---

## 2. As 8 armadilhas que custaram 3 dias (não reabra)

1. **Fixes da VM nova sem push**: MySQL 8 no dump/pool + seed do agente
   (`5164193e`) viviam só local. → cherry-pick para a branch de deploy.
2. **`socket.io` era dependência dev** (via `@types/socket.io`): o
   `npm prune --omit=dev` do Dockerfile o derrubava e o container caía com
   `Cannot find module 'socket.io'`. → promovido a dependência de produção.
3. **CSP gravado no BUILD**: o `frame-src` do player vem de `PG_SOFT_H5_URL`
   lida em `next.config.ts`, que o Next congela no build (routes-manifest).
   Env de runtime sozinha não bastava → a variável também em `build_env`,
   consumida pelo Dockerfile via `--mount=type=secret,id=env`.
4. **Next 16**: `allowedDevOrigins` saiu de `experimental` (raiz do config).
5. **PAM em 3 camadas erradas**: compose baixava branch morta (404) → `main`;
   app em ambiente/rede diferente do player → movido para o env 1; proteção
   anti-SSRF do player recusava IP → `PAM_BASE_URL` = hostname do container +
   `PLAYER_ALLOWED_INTERNAL_HOSTS`; `PAM_INTERNAL_BFF_SECRET` faltava nos dois
   apps.
6. **Service worker do shell com scope `/`**: sem o header
   `Service-Worker-Allowed: /` o navegador rejeitava o registro (erro de scope
   no console). → middleware no serviço.
7. **Proxy do cais derrubava o socket.io** a cada ~15-20 s ("ping timeout" no
   log do container). → `pingTimeout: 60000` no `new Server(...)`.
8. **Cache velho do browser persistente** (a última): os dias de tentativas
   gravaram cache HTTP + service worker quebrados no perfil
   (`/content/navegador/perfil`); todo reload reaproveitava o estado ruim e o
   shell parava no splash sem buscar o config. Perfil NOVO sempre completou o
   boot. → limpar `Default/{Cache, Code Cache, blob_storage, Service Worker,
   CacheStorage, IndexedDB, Local Storage}` e reiniciar o browser. **O jogo
   aparece em <40 s.**

Sintoma de cada uma, para reconhecer sem reler: (1) splash parado sem assets
no log; (2) container "parou ou reiniciou"; (3) iframe "This content is
blocked"; (4) `TS2353 allowedDevOrigins`; (5) erro anti-SSRF no login /
compose 404; (6) erro de scope no console; (7) "ping timeout" em cascata;
(8) splash eterno com config nunca buscado (log do serviço mudo depois do
`ad_adv_dfp_test.js`).

---

## 3. Passo a passo perfeito

### A. DONO — o jogo no SEU navegador (2 min)

1. Abra `https://esmeralda-player.apps.in100tiva.com/jogos/pg/126`.
2. Se aparecer splash/parado **uma vez**: limpe o cache deste site —
   ícone 🔒 (ou ⚙) na barra de endereço → **Configurações do site** →
   **Limpar dados** (ou simplesmente **Ctrl+Shift+R** = hard reload; ou aba
   anônima). Motivo: armadilha 8.
3. Login se pedido: `teste-cais@lab.igaming.test` / `TesteCais#2026!`.
4. **Métrica de sucesso**: em até ~40 s aparece a cena de intro do Fortune
   Tiger (portão 3D + pétalas + "© PG SOFT") e, em seguida, o tabuleiro com os
   rolos; o botão de girar responde (saldo muda).
5. Se travar de novo: anote (a) qual navegador e versão, (b) celular ou PC,
   (c) tem extensão de bloqueio de anúncio/privacidade ligada, (d) screenshot
   da tela. Isso diferencia a armadilha 8 de algo novo (ex.: bloqueador
   cortando o GTM/DFP do shell).

### B. DONO — cofre `kh` no Colab (1 min, quando der)

1. No notebook aberto, confira o secret KEK do KeyHybrid no painel 🔑 Secrets.
2. Rode a **célula 7b** (KeyHybrid). Ela baixa o binário, restaura o cofre do
   Drive e cria o `kh`. Sem ela, os tokens vivem só no disco local da VM
   (`~/.config/core-zero/`) e somem quando a máquina desligar.
3. **Métrica**: `kh list` mostra os aliases (ex.: `github`).

**O que a IA precisa saber para o `kh` responder (custou 10 chamadas em
11/dez):** o gateway sobe em porta aleatória (`--http=127.0.0.1:<porta>`, ex.
18095) mas o CLI só fala `127.0.0.1:8090`, e o home dele é `/root` por padrão.
Então, no shell da IA:

```sh
H=$(ls -d /content/key*/ | head -1); export KEYHYBRID_HOME="${H%/}"   # guarda barra o literal
setsid nohup socat TCP-LISTEN:8090,fork,reuseaddr TCP:127.0.0.1:<porta> >/tmp/kh-fwd.log 2>&1 </dev/null &
kh list    # => ALIAS github, teste-colab
```

Depois o push é `kh run --env GH_TOKEN=github -- git push origin main`: o
credential helper do gitconfig global lê `$GH_TOKEN` e nada é gravado em
arquivo. Se voltar `remote: Invalid username or token`, o token do alias
`github` expirou — confira com
`kh run --env GH_TOKEN=github -- sh -c 'curl -s -o /dev/null -w "%{http_code}\n" https://api.github.com/user -H "Authorization: Bearer $GH_TOKEN"'`
(401 = trocar o token; 200 = o problema é outro).

### C. DONO — tela viva da VM se o splash voltar (1 min)

O browser do Kimi (célula 7a) usa perfil persistente em
`/content/navegador/perfil`. Se o jogo travar no splash lá dentro:
1. matar o chrome: `pkill -9 -f "ms-playwright/chrome"`;
2. `rm -rf "/content/navegador/perfil/Default/"{Cache,"Code Cache",blob_storage,"Service Worker",CacheStorage,IndexedDB,"Local Storage"}`
   (os logins do cais/github ficam em `Cookies` e sobrevivem);
3. pedir ao Kimi para reabrir a página.

### D. IA — verificar/reezer o stack de pé (comandos e métricas)

**Sem o token do cais em mão:** o painel `https://cais.in100tiva.com` aceita
login com GitHub ("Continue with GitHub") e a sessão do browser lê deploys,
logs do container e configurações pela UI — foi por aí que se leu o deploy #51
em 11/dez. O `curl` abaixo só funciona com o token (`~/.config/core-zero/` ou
um alias `cais` no cofre).

```sh
T=$(cat ~/.config/core-zero/cais.token)          # token admin do cais
# 1. saúde do serviço de jogos
curl -s https://pgsoft-h5.apps.in100tiva.com/status          # => {"status":"operational"}
# 2. launch (cria usuário no MySQL e devolve token)
curl -s -X POST https://pgsoft-h5.apps.in100tiva.com/api/v1/game_launch \
  -H 'Content-Type: application/json' \
  -d '{"agentToken":"demo-token","secretKey":"demo-secret","user_code":"teste-cais","game_type":"slot","provider_code":"pg","game_code":"fortune-tiger","user_balance":1000}'
#    => status 1 + launch_url com &t=<token>
# 3. sessão e spin (troque <tk> pelo token do passo 2)
curl -s -X POST https://pgsoft-h5.apps.in100tiva.com/web-api/auth/session/v2/verifySession \
  -H 'Content-Type: application/json' -d '{"tk":"<tk>","gi":"126"}'   # => dt.st=1
curl -s -X POST https://pgsoft-h5.apps.in100tiva.com/game-api/fortune-tiger/v2/Spin \
  -H 'Content-Type: application/json' -d '{"atk":"<atk-do-verifySession>","cs":1,"ml":1}'
#    => HTTP 200 com dt.si.rl = [9 rolos]
# 4. boot visual do H5 (o renderer ocupado engole screenshot; use screencast)
node scripts/probe-h5.js "" headless /tmp/probe
#    => "screencast salvo" + no log do container: REQ 200 /126/8270b42ff8.8314f.json
# 5. deploys: GET /api/apps/<id>/deployments até status succeeded
```

Métricas mínimas de "está de vez":
- `/status` → `{"status":"operational"}` em < 2 s;
- spin → HTTP 200 com array `rl` de 9 números em < 5 s;
- probe headless → screencast com a cena de intro (não o splash preto);
- log do container (`/api/apps/7/logs`) sem "ping timeout" em cascata e com os
  REQ do config/assets após o boot.

---

## 4. Quem faz o quê

| Tarefa                                      | Quem    | Como |
| ------------------------------------------- | ------- | ---- |
| Testar o jogo no PC próprio (hard reload se preciso) | DONO | §3.A |
| Célula 7b / secret KEK do cofre             | DONO    | §3.B |
| Limpar cache do browser da VM               | DONO ou IA | §3.C |
| Subir/redeployar apps, banco, envs, deploys | IA      | §3.D |
| Diagnóstico de splash/cache/proxy           | IA      | histórico deste runbook |
| Financial Core no cais (carteira FCRED)     | IA (próxima etapa) | app novo + `FINANCIAL_CORE_TOKEN_SECRET` no player |

---

## 5. Prompt para a IA (métrico, autocontido)

```text
CONTEXTO
- Repo: github.com/Fazenda-De-Money/Cassino (branch main = feat/cais-pgsoft-h5-deploy).
  Cassino "Esmeralda Bet": player Next.js (apps/player) + serviço de jogos H5 da
  PG Soft (services/pgsoft-h5, Express+MySQL+socket.io) + PAM (apps/backoffice).
- Plataforma: cais (VPS do dono, https://cais.in100tiva.com), token admin em
  ~/.config/core-zero/cais.token. Apps: pgsoft-h5 (id 7), esmeralda-player (id 6),
  core-zero-pam-staging (id 5), banco MySQL id 3 (cais-db-pgsoft).
- Trabalho no Drive: /content/estudo/fazenda-cassino (worktree em main).
  Drive é LENTO: git status/du/checkout demoram minutos; para iteração rápida
  use worktree em /tmp (git worktree add /tmp/deploy origin/main).

OBJETIVO
Deixar os 10 jogos PG Soft H5 jogáveis no cais, linkados ao player, e manter
tudo verificável por métricas (nada de "deve estar funcionando").

PASSOS COM MÉTRICA (pare na primeira falha e trate o ramo)
1. curl -s https://pgsoft-h5.apps.in100tiva.com/status
   ESPERA: {"status":"operational"} (<=2 s). SENÃO: olhe
   GET /api/apps/7/deployments (status failed?) e /api/deployments/<id>/logs.
2. POST /api/v1/game_launch (agent demo-token/demo-secret, user_code de teste)
   ESPERA: status 1 + launch_url com &t=<token>. SENÃO: banco (query_database
   do cais: SELECT count(*) FROM users; seed em services/pgsoft-h5/seed.sql;
   apidb.sql é o schema MySQL 8).
3. verifySession {tk:<token>, gi:"126"} ESPERA: dt.st=1 e dt.tk=<atk>.
   Spin {atk:<atk>, cs:1, ml:1} ESPERA: HTTP 200 com dt.si.rl (9 números).
4. Boot visual: node /content/estudo/scripts/probe-h5.js "" headless /tmp/probe
   ESPERA: linha "screencast salvo" + REQ 200 de /126/8270b42ff8.8314f.json no
   log do container (GET /api/apps/7/logs). SENÃO e splash no log: o browser
   tem cache/SW velho — limpe Default/{Cache,"Code Cache",blob_storage,
   "Service Worker",CacheStorage,IndexedDB,"Local Storage"} do perfil e reinicie.
5. Player: GET /jogos/pg = 200; /jogos/pg/126 sem "SERVICO_PGSOFT_INDISPONIVEL";
   CSP servida com frame-src incluindo https://pgsoft-h5.apps.in100tiva.com
   (curl -sI | grep frame-src). SENÃO: confira env PG_SOFT_H5_URL E
   build_env do app 6 (o CSP é gravado no build!) e redeploy.
6. Login: POST /api/auth/register ou /login com teste-cais@lab.igaming.test
   ESPERA: conta criada/sessão sem "PAM_INTERNAL_BFF_SECRET ausente" nem
   "Host ... bloqueado por anti-SSRF". SENÃO: apps 5+6 com o mesmo
   PAM_INTERNAL_BFF_SECRET; PAM_BASE_URL=http://cais-core-zero-pam-staging-pam-1:3310
   e PLAYER_ALLOWED_INTERNAL_HOSTS=idem; PAM no environment_id do player.

DEFINIÇÃO DE FEITO
- Itens 1-6 verdes; commits só em feat/cais-pgsoft-h5-deploy com push (branch e
  main ff); doc docs/integration/pgsoft-h5.md refletindo qualquer mudança.
- Pendências conhecidas e aceitas: cofre kh (célula 7b do dono), Financial
  Core (carteira) e screenshot do board em browser headed da VM (renderer
  satua sem GPU; headless prova o boot).

PROIBIÇÕES
- Não reabrir as 8 armadilhas do RUNBOOK §2 sem evidência nova.
- Não gravar token em arquivo do Drive/repo; tokens só em
  ~/.config/core-zero/ (local) ou no cofre.
- Commits sem assinatura de IA; autor = dono (git config já está).
```

---

## 6. Arquivos de apoio

- `scripts/probe-h5.js` (nesta pasta do repo): sonda do boot H5 (console +
  requests + screencast; modos `headless` | `headed` | `persistent`). Requer
  Chromium do Playwright e, na VM do Colab, o perfil persistente em
  `/content/navegador/perfil`.
- `docs/integration/pgsoft-h5.md` (no repo): arquitetura + o histórico das
  armadilhas, incluindo a do cache velho.
- Capturas: `cais-vitrine-pg.png`, `cais-fortune-tiger.png`,
  `tela-viva-final.png` (o jogo na tela viva da VM),
  `probe-boot-fortune-tiger.png` (frame do screencast do passo 4: intro 3D do
  Fortune Tiger, coluna retrato no centro com blur de preenchimento nas laterais
  — é assim que o PG Soft renderiza em viewport deitada, não é defeito) e
  `site-fortune-tiger-funcionando.png` (o **site** — player com o jogo dentro do
  iframe, header "Fortune Tiger" e link "← todos os jogos").

## 7. Tokens e push (11/dez/2026)

O PAT do alias `github` no cofre estava morto (`401 Bad credentials` na API e
`Invalid username or token` no push) e a sessão do GitHub no perfil do browser
também tinha caído. Reito: dono logou no GitHub → PAT clássico criado pela IA
com scope `repo`, validade 90 dias (**expira 11/mar/2027**) →
`cofre.cadastrar(..., "github", <token>)` → push de `main` e
`feat/cais-pgsoft-h5-deploy` até `68c74647`.

O que isso destrava e o que não destrava:

- Destrava: `git push`/`pull` via `kh run --env GH_TOKEN=github -- git ...`.
- **Não destrava:** o cais. O token admin do cais não tem alias no cofre e o
  arquivo local sumiu, então `GET /api/apps/7/logs`, deploys e envs continuam
  inacessíveis. Cadastrar `cais` (e `cais-deploy`) no cofre quando o dono tiver
  os tokens em mão.
- O `socat` que encaminha 8090 → porta do gateway morre com a VM: refaça na
  sessão nova (receita no §3.B).

## 8. O shell H5 trava a aba — a réplica nativa é o caminho (11/dez/2026)

Armadilha 9, a que contradiz a 8: com a main atual, **perfil novo não completa mais o
boot do H5**. O shell baixa ~48 arquivos em 2 s e entra em loop no carregador de
módulos (`/shared/f72f5b9e6e/index.js` com caminho sem domínio), antes de pedir a
sessão; a rota de launch remove `or`/`api` da URL e sem eles o build cai nesse caminho
relativo. Sintoma no owner: a aba congela (nem o DevTools abre) enquanto as outras
abas normais. Medido: a sonda de fps fica >14 min presa na perna `/jogos/pg/126`.

Medição de fps por rota (Chrome headless da VM, software rasterization):

| Rota | fps | canvas |
| --- | --- | --- |
| `/catalog`, `/demos/mines` | 60 | nenhum |
| `/demos/imperial-tiger?renderer=pixi`, `/demos/obsidian-bull` | 34-37 | WebGL 432×936 |
| `/demos/imperial-tiger` (nativo) | **60** | nenhum |

Por isso o Fortune Tiger foi recriado em **DOM/CSS puro**
(`apps/player/src/components/fortune-tiger/ImperialTigerNativeGame.tsx`, commits
`eec8a91f` + `37d606e8`), usando os assets do próprio build H5: símbolos e backdrop
(`public/art/imperial-tiger/`), poses do tigre (idle/gesture/golden), trilha e efeitos
(`public/audio/fortune-tiger/*.mp3`, copiados de `services/pgsoft-h5/src/public/126/`) e a
matemática dos 483 desfechos extraídos de `linhaganhotiger.ts`
(`src/lib/fortune-tiger-outcomes.ts` + `fortune-tiger-math.ts`). O Pixi antigo continua
em `?renderer=pixi`. Provas: `tigre-nativo-funcionando.png`, sonda com 0 erros de
console, prêmio e free spins vindo do Spin do serviço.

Duas lições que custaram:

- `apps/player/public/126/` **não está no git** (só no disco da VM): os mp3 davam 404 no
  deploy. Asset do jogo nativo vai pra `public/` versionado, não pra cópia do H5.
- O CSP do player (`connect-src 'self'`) barrava o fetch do `verifySession`/Spin pro host
  do jogo; `connect-src` agora inclui a origem do pgsoft-h5 no `proxy.ts` **e** no
  `next.config.ts` (os dois montam o header).

## 9. O que falta pro Fortune Tiger original fechar 100% (11/dez/2026)

O shell H5 (build B) pede bundles que a nossa cópia do H5 (build A) não tem. O
loader sobe 0→89% e para em **C1009 / "Launch Failed"** com retry interno e
zero erro de rede. Os dez arquivos abaixo não existem em lugar nenhum
alcançável (repo, bundle git de 151 MB parcial, CDN `public.icgxzz3el.com`,
site da PG, Stake, `handoff/`, fontes dos outros cassinos); hoje cada um tem
uma **cópia de vizinho** — nome certo, conteúdo de bundle irmão:

```
shared/d56091e6dc/8e5573f9bf.db3c0.json
shared/b4f8165174/2b3209ff81.9612e.json
shared/f72f5b9e6e/e2897e9175.85838.json
shared/8e5f11ad96/94fe3de9df.d0141.json
shared/37fadb0591/414cfc6df9.8c694.json
shared/3d9bb7755c/72de2246ce.67acb.json
126/e196db4ca9.64939.json
126/assets/resources/import/0f/0f2bbc437.105f3.json
126/assets/resources/import/02/02776b019.0e7f1.json
126/assets/resources/import/01/010589424.10cd3.json
```

Com o build H5 completo em mãos (zip ou um casino que o sirva inteiro), colar
esses dez arquivos em `services/pgsoft-h5/src/public/` e redeployar fecha o
jogo — o resto da cadeia já está verde: guia responde (~0,08 s), 0 erros de
console, sessão inicia, socket.io sobe, `or`/`api` apontando pro nosso host,
domínio `api.apps.in100tiva.com` com cert no cais, rotas `GameName/Get` e do
config de bundle no lugar.

## 10. GitHub App e o gatilho do deploy (11/dez/2026)

Os apps `pgsoft-h5` (7) e `esmeralda-player` (6) estão bindados no GitHub App
**`cais-in100tiva`** (Configurações → Geral & Build → "Integrações, Previews &
Nó de Execução" → GitHub App). O App `cais-a43ec1a3` foi criado pelo Manifest
Flow em 11/dez e está *conectado* ao cais, mas **sem bind** — fica para quando
o repo virar privado ou para PR previews.

O gatilho é o webhook de **instalação** do App na **org**: ele não aparece em
`GET /repos/Fazenda-De-Money/Cassino/hooks` (retorna `[]`) nem na página de
instalações da conta pessoal SALOMBRAS — só em
`github.com/organizations/Fazenda-De-Money/settings/installations`, onde
`cais-in100tiva` está listado. Push na branch acompanhada → GitHub entrega ao
App → o cais valida com o segredo do App e enfileira o deploy. Medido em
11/dez: #49, #51, #53 e #55, todos `succeeded` ~1 min após cada push.

O que **não** dispara, medido no mesmo dia: webhook de repositório (0 no repo);
scheduler do cais (tick de 30 s = backup, uptime, tasks e limpeza de Docker,
sem poll de git); auditoria do cais (não registra evento de deploy).

Com o token do cais no cofre, a API volta a ser legível:

```sh
kh run --env CAIS_TOKEN=cais -- sh -c \
  'curl -s -H "Authorization: Bearer $CAIS_TOKEN" https://cais.in100tiva.com/api/apps/7/logs'
```

## 11. Última verificação completa (11/dez/2026)

Passos 1-6 do §5 todos verdes, medidos: `/status` operational em 1,2 s;
`game_launch` status 1 com `&t=` em 1,0 s; `verifySession` `dt.st=1` + `atk`;
Spin HTTP 200 com `dt.si.rl` de 9 números em 1,1 s; probe headless com
"screencast salvo", REQ 200 de `/126/8270b42ff8.8314f.json` e zero requests
falhadas; `/jogos/pg` e `/jogos/pg/126` 200 sem `SERVICO_PGSOFT_INDISPONIVEL` e
CSP com `frame-src 'self' https://pgsoft-h5.apps.in100tiva.com`; login
`teste-cais@lab.igaming.test` 200 com `sessionId` (sem erro de PAM/anti-SSRF).

Dois detalhes novos que o §3 não cobria:

- O login do player exige header `Origin` (sem ele: `403 CSRF_ORIGIN_MISMATCH`).
  Em curl: `-H "Origin: https://esmeralda-player.apps.in100tiva.com"`.
- A cópia do repo no Drive (`fazenda-cassino`) pode ficar atrás do remote: em
  11/dez o `main` local estava 3 commits atrás de `origin/main` com a árvore
  limpa. Conferir com `git log --oneline HEAD..origin/main` e cerrar com
  `git merge --ff-only origin/main`. `git status` no Drive leva ~2 min.