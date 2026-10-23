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

---

# AGENTS.md — Política Permanente do Terminal 4 (`core-zero-t04-payments`)

Escopo exclusivo deste worktree: **Payment Simulator, Risk Engine, Webhook Processor, Reconciliação e Security Hardening (Terminal 4)**.
Idioma obrigatório para documentação, comentários, commits e respostas: **pt-BR** (exceto termos técnicos, nomes de arquivo, código e comandos). Nunca incluir assinaturas de IA em commits, branches, código ou documentos.

---

## 1. Política Permanente Local-Only (Crítica)

`LOCAL_ONLY = TRUE`
`REMOTE_PUBLICATION_ALLOWED = FALSE`
`REMOTE_DEPLOYMENT_ALLOWED = FALSE`
`REAL_MONEY_ENABLED = FALSE`

É **expressamente proibido**:
- Executar `git push`.
- Publicar branches, tags ou releases.
- Abrir PRs ou Issues remotamente.
- Acionar GitHub Actions remotamente.
- Realizar deploy externo ou expor portas fora de `127.0.0.1` (`0.0.0.0` proibido).
- Utilizar dinheiro real, credenciais produtivas ou provedores financeiros ativos.
- Executar `git rebase`, `amend`, `squash` ou reescrever histórico commitado.
- Enviar código ou segredos para serviços externos.

---

## 2. Granularidade de Commits e Armazenamento de Futuras PRs

- **Limite preferencial:** até **400 linhas** alteradas (`adições + exclusões`).
- **Limite absoluto:** **500 linhas** alteradas (`adições + exclusões`). Caso ultrapasse, dividir em unidades funcionais menores antes de commitar.
- Antes de **cada** commit, executar obrigatoriamente:
  ```bash
  git diff --cached --stat
  git diff --cached --numstat
  git diff --cached --check
  ```
- Separar schemas, interfaces, validações, adaptadores, serviços, state machines, testes, fixtures, correções de segurança, scripts, instrumentação, benchmarks e documentação.
- Preservar todas as branches locais e registrar cada futura PR em `docs/pending-prs/terminal-04/PR-T04-XXX.md` (continuando a numeração existente).

---

## 3. Isolamento entre Terminais e Fonte Única de Verdade

- **Escopo principal do Terminal 4:** `src/payments/`, `src/webhooks/`, `src/risk/`, `src/security/`, `src/core/`, `src/db/`, `src/routes/`, `tests/`, `scripts/`, `load/`, `fixtures/`, `infra/`, `docs/security/`, `docs/reports/`, `docs/supply-chain/`, `docs/operations/`, `docs/integration/`, `docs/pending-prs/terminal-04/`.
- **Proibido modificar diretamente:** `internal/engine/`, `internal/ledger/`, `internal/rng/`, `internal/wallet/`, `apps/backoffice/`, nem o banco PostgreSQL do Financial Core (`Terminal 1`).
- **Fonte única de verdade (runtime integrado):** `FinancialCore` (`127.0.0.1:8080`, Terminal 1) via adaptador HTTP loopback baseado em `../core-zero-financial-core/api/openapi.yaml`, sem fallback financeiro silencioso.
- **Porta padrão do Payment Simulator:** `127.0.0.1:8082`.
- **Regras da Suíte DEV preservadas:** sempre checar callers via CodeGraph/grep antes de refatorar, aplicar escada Ponytail (menor mudança completa com reuso primeiro), usar KeyHybrid (`kh`) caso precise de segredos externos, e nunca expor `service_role` ou segredos em logs/respostas.
