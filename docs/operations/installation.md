# Documentação de Instalação e Execução Local — `CORE_ZERO`

> **Ambiente exclusivamente privado e local (`127.0.0.1`).** Não requer nem aceita credenciais financeiras reais.

---

## 1. Pré-requisitos

- **Node.js:** `>= 24.0.0` (testado com `v24.23.0` e `node:sqlite` nativo)
- **pnpm:** `10.x` (`10.34.5`)
- **Go:** `1.26.0` (para os pacotes da Missão 02 em `internal/` e `cmd/`)
- **Python 3.12 + `uv`** (opcional para simulador Monte Carlo em `sim/` e `semgrep`)
- **Ferramentas opcionais locais (via `mise` / `uvx`):** `k6`, `gitleaks`, `trivy`, `semgrep`

---

## 2. Instalação Hermética (Missão 04)

```bash
cd /home/curto-circuito/Documentos/DEV/core-zero
cp .env.example .env   # opcional; em dev/test segredos efêmeros sim_only_* são gerados automaticamente
pnpm install --frozen-lockfile
pnpm run build
```

---

## 3. Execução Local (Loopback Privado)

```bash
# Modo desenvolvimento (tsx)
pnpm run dev

# Modo compilado (produção simulada local em 127.0.0.1:3080)
pnpm start
```

Verificar saúde:
```bash
curl -s http://127.0.0.1:3080/health
```

---

## 4. Comandos de Verificação e Auditoria

```bash
# 1. Qualidade estática e suíte completa da Missão 04
pnpm run typecheck && pnpm run lint && pnpm test

# 2. Gates financeiros, autorização, reconciliação e backup/restore
pnpm run verify:authz
pnpm run verify:invariants
pnpm run verify:reconciliation
pnpm run verify:backup

# 3. Suítes irmãs do monorepo (Go, Backoffice e Python)
go test -race -count=1 ./...
(cd apps/backoffice && pnpm install --frozen-lockfile && pnpm test)
(cd sim && .venv/bin/pytest -q)

# 4. Benchmark de carga k6 + verificação pós-carga
npx tsx scripts/run-k6-benchmark.ts
```
