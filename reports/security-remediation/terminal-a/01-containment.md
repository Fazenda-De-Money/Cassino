# 01 — Contenção Imediata (Onda 0A)

## 1. Superfície de Rede e Processos Locais

- **Bind de rede observado:** exclusivo em `127.0.0.1` (`5432` PostgreSQL de testes locais, `5438` PostgreSQL `pgdata-15a1` preservado sem alterações, `6379` Redis local, `8090` KeyHybrid).
- **Exposição externa:** `0` listeners em `0.0.0.0`, `::` ou IPs roteáveis públicos relacionados a serviços CORE_ZERO.
- **Containers e proxies reversos ativos no início:** `0` containers Docker ativos e `0` processos `pgsoft`, `nginx`, `caddy` ou túneis `cloudflared`.
- **Isolamento de ambiente:** nenhuma alteração em `Cassino/`, worktrees do Terminal B (`Cassino-design-lab`, `core-zero-t05-game-lab`), nem no banco `:5438`.
- **Teste HTTP descartável:** executado exclusivamente em `127.0.0.1:13102` e encerrado imediatamente com confirmação `ss -tlnp` vazia para `:13102`.

## 2. Inventário de Ferramentas Disponíveis vs Indisponíveis

| Ferramenta | Status no Host | Uso / Observação |
|---|---|---|
| `go` `1.26.11` | Disponível | Suítes completas `-race`, `go vet` |
| `gosec` `dev` | Disponível | Análise estática Go (Game Engine & Financial Core) |
| `govulncheck` `v1.10.0` | Disponível | Auditoria OSV/Go modules |
| `trivy` `0.77.0` | Disponível via `mise` | `trivy config` (Dockerfiles) e `trivy fs` |
| `gitleaks` `8.30.1` | Disponível via `mise` | Varredura `--no-git`, `.next/static` e histórico Git |
| `semgrep` `1.188.0` | Disponível offline via `uvx` | Regras customizadas `.semgrep/` |
| `pnpm` `10.34.5` / `npm` | Disponível | `typecheck`, `lint`, `test`, `build`, `audit` |
| PostgreSQL `17.12` / `pg_dump` / `pg_restore` | Disponível via `mise` | Testes reais de RLS, backup e restauração |
| `osv-scanner`, `zaproxy`, `codeql`, `pg_prove`, `squawk` | Indisponíveis no host | Registrados como `BLOCKED` / `NOT_TESTED` em CI futuro |
