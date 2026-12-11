# 11 — Backlog Obrigatório Pós-Integração & Restrições Permanentes

Estes itens **não** devem ser iniciados durante `SECURITY-01C` e ficam planejados para ciclos dedicados após `INTEGRATION-01`, mantendo o bloqueio de produção até sua resolução.

## 1. Backlog Técnico Priorizado (Seção 13)

| # | Domínio | Ação Necessária | Achado(s) |
| --- | --- | --- | --- |
| 1 | Controle de Acesso Admin | Habilitar **WebAuthn/Passkeys**, rede **Zero Trust / VPN / mTLS** na borda `cz_edge_admin` e término TLS real. | `AUDIT-A-MED-008` |
| 2 | Browser Security (CSP) | Substituir `'unsafe-inline'` em `script-src`/`style-src` por nonces dinâmicos via middleware SSR coordenado com Terminal B. | `AUDIT-A-MED-001` |
| 3 | Armazenamento em Repouso | Avaliar SQLCipher ou criptografia de volume dedicada para `cz_pam_sqlite`. | `AUDIT-A-MED-006` |
| 4 | Privacidade & LGPD | Implementar política automatizada de retenção e anonimização/exclusão cross-store (SQLite PAM + WAL Game Engine + PG Financial Core). | `AUDIT-A-MED-006` |
| 5 | Supply Chain Containers | Fixar todas as imagens base por digest **`@sha256`** em `compose.staging.yml` (`postgres`, `redis`) e 4 Dockerfiles (`financial-core`, `game-engine`, `sim-report`, `payments`). | `AUDIT-A-MED-004` |
| 6 | Builds Herméticos | Adicionar `package-lock.json` congelado em `apps/backoffice` (trocar `npm install` por `npm ci`) e remover `git fetch` externo em tempo de build do `apps/player/Dockerfile:18`. | `AUDIT-A-HIGH-007` |
| 7 | Credenciais Compartilhadas | Executar `09-credential-rotation-runbook.md` na instância `:5438` e avaliar ativação default segura em `pool.go` (`ForbidPostgresRole`). | `AUDIT-A-HIGH-004` |
| 8 | Consistência Financeira | Unificar definitivamente carteira `PAM VCR` e demos sob único ledger sintético/autoritativo (`FINANCIAL_CORE_PG`), removendo métricas JSON `/tmp`. | `AUDIT-A-HIGH-008`, `HIGH-009` |
| 9 | Ferramentas Pendentes | Rodar `osv-scanner`, `zaproxy` (DAST local), `codeql`, `pg_prove`, `squawk` e Semgrep online (`p/owasp-top-ten`) + revisão de `use-aviador-game.ts:312`. | `AUDIT-A-NT-001..006` |
| 10 | Cobertura E2E Integrada | Executar suíte full-stack + Playwright completa e fechar `/api/services/health` e `/api/verify` (auth/sanitização/rate-limit) antes de exposição fora do loopback. | `AUDIT-A-HIGH-001`, `NT-007`, `LOW-003` |

## 2. Invariantes Permanentes (Nunca Reativar Sem Autorização Formal)

- **Arcade Crash Demo:** mantido isolado em HTTP `410 ARCADE_CRASH_ISOLATED` (`AUDIT-A-CRIT-008`).
- **`services/pgsoft-h5`:** mantido removido do código ativo e rotas `/api/pg/launch` em `410` (`AUDIT-A-CRIT-001..003,009`).
- **Campanhas / Crédito R$ 10 por indicação condicionada a depósito:** mantido bloqueado como `BLOCKED_LEGAL_REVIEW` (`AUDIT-A-MED-005`).
- **Produção / Dinheiro Real:** `NOT_APPROVED_FOR_PRODUCTION`, `REAL_MONEY_ENABLED=false`, dados sintéticos exclusivos.
