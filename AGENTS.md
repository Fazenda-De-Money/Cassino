# AGENTS.md — Política Permanente do Terminal 2 (`core-zero-t02-game-engine`)

Escopo exclusivo deste repositório/worktree: **Game Engine & RNG Integration (Terminal 2)**.
Idioma obrigatório para documentação, commits e respostas: **pt-BR** (exceto termos técnicos, código e comandos). Nunca incluir assinaturas de IA em commits, código ou documentos.

---

## 1. Política Permanente Local-Only (Crítica)

```text
LOCAL_ONLY = TRUE
REMOTE_PUBLICATION_ALLOWED = FALSE
REMOTE_DEPLOYMENT_ALLOWED = FALSE
REAL_MONEY_ENABLED = FALSE
```

É **expressamente proibido**:
- Executar `git push`.
- Abrir Pull Requests ou Issues remotas.
- Publicar branches, tags ou releases.
- Acionar GitHub Actions remotamente.
- Realizar deploy externo ou expor serviços fora de `127.0.0.1`.
- Executar squash de commits ou reescrever históricos existentes (`rebase`, `amend`, `reset --hard` em histórico commitado).
- Enviar código ou segredos a scanners externos.
- Modificar `../core-zero-financial-core`, `../core-zero-t03-backoffice`, `apps/backoffice/`, `src/payments/`, `src/webhooks/` ou `src/risk/`.

---

## 2. Granularidade dos Commits e Futuras PRs

- **Limite preferencial:** até **400 linhas** alteradas (`adições + exclusões`).
- **Limite absoluto:** **500 linhas** alteradas (`adições + exclusões`).
- Antes de **cada** commit, executar obrigatoriamente:
  ```bash
  git diff --cached --stat
  git diff --cached --numstat
  git diff --cached --check
  ```
- Formato das mensagens: `<tipo>(<escopo>): <descrição>` (`feat`, `fix`, `test`, `perf`, `refactor`, `docs`, `chore`).
- Armazenar todas as futuras PRs em `docs/pending-prs/terminal-02/PR-T02-XXX.md` com manifesto consolidado em `docs/pending-prs/terminal-02/MANIFEST.md`.
- Preservar integralmente todas as branches locais de PRs.

---

## 3. Escopo e Invariantes do Game Engine

- **Escopo principal:** `internal/{engine,model,rng,verifier,wallet,ledger,audit,auth,httpapi,observability,integration}/`, `cmd/{engine-cli,test-vectors,game-engine-server}/`, `api/`, `load/`, `sim/`, `docs/{research,audit,integration,pending-prs/terminal-02}/`.
- **Fonte única de verdade financeira:** no runtime integrado, usar exclusivamente o **Financial Core** via `Mission01HTTPAdapter` (`X-API-Key`, `/v1/*`) — proibido fallback silencioso para `internal/ledger` em memória.
- **RNG:** somente `crypto/rand` + `HMAC-SHA256` em produção; `internal/rng/detrng` estritamente isolado de `cmd/engine-cli`, `cmd/game-engine-server`, `internal/engine` e `internal/httpapi`.
- **Porta padrão local do Game Engine HTTP Service:** `127.0.0.1:8081`.
