# Inventário de Dependências e Cadeia de Suprimentos (`SBOM`) — `CORE_ZERO`

**SBOM CycloneDX v1.7 gerado pelo Trivy:** [`sbom/bom.cdx.json`](../../sbom/bom.cdx.json) (`186` componentes catalogados)
**Lockfile hermético Missão 04:** [`pnpm-lock.yaml`](../../pnpm-lock.yaml)
**Relatório `pnpm audit`:** [`reports/pnpm-audit.json`](../../reports/pnpm-audit.json) (`0` vulnerabilidades)

---

## 1. Dependências Runtime (Missão 04 — `package.json`)

| Pacote | Faixa Declarada | Papel no `CORE_ZERO` |
| --- | --- | --- |
| `fastify` | `^5.7.1` | Servidor HTTP loopback (`127.0.0.1`), hooks de request/response e parser `rawBody` |
| `@fastify/cors` | `^11.0.1` | Restrição explícita de origens via allowlist |
| `@fastify/helmet` | `^13.0.2` | Headers de segurança HTTP (`CSP`, `nosniff`, etc.) |
| `@fastify/rate-limit` | `^10.3.0` | Rate limiting configurável e segregado por rota/assinatura |
| `zod` | `^4.6.7` | Validação estrita de configuração e contratos de entrada (atualizado de `3.25.76` após `AUD-017`) |

*Recursos nativos Node.js v24 utilizados sem dependência externa:* `node:sqlite` (`DatabaseSync`, `backup`), `node:crypto` (`scryptSync`, `createHmac`, `createHash`, `timingSafeEqual`, `randomBytes`, `randomUUID`).

---

## 2. Dependências de Desenvolvimento e Testes (Missão 04)

| Pacote | Faixa Declarada | Papel |
| --- | --- | --- |
| `typescript` | `^5.9.3` | Compilação `tsc` (`strict: true`) |
| `tsx` | `^4.21.0` | Execução direta de scripts de verificação (`verify:*`, `run-k6-benchmark.ts`) |
| `vitest` | `^4.0.18` | Suíte de testes unitários, integração, E2E e segurança |
| `@vitest/coverage-v8` | `^4.0.18` | Cobertura V8 |
| `@types/node` | `^24.10.1` | Tipagem Node 24 |
| `eslint`, `@eslint/js`, `typescript-eslint`, `globals` | `^9.39.2` / `^8.53.1` / `^17.0.0` | Lint estático e bloqueio de imports financeiros reais |

---

## 3. Outros Ecossistemas no Monorepo

- **Motor Go (`go.mod`):** `go 1.26.0` — 100% biblioteca padrão no núcleo (`crypto/rand`, `crypto/hmac`, `crypto/sha256`, `net/http`, `sync`), sem dependências externas em `go.mod`.
- **Backoffice Next.js (`apps/backoffice/package.json`):** verificado separadamente via `apps/backoffice/pnpm-lock.yaml` e incluído no SBOM CycloneDX gerado na raiz.
- **Simulador Python (`sim/`):** usa ambiente virtual isolado em `sim/.venv/` (NumPy/SciPy/Matplotlib/pytest).
