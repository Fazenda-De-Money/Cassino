# 16 — Matriz de Riscos Residuais, Bloqueios e Dependências Externas

- **Regra de decisão:** O ambiente continua **bloqueado para produção** (`NOT_APPROVED_FOR_PRODUCTION`) até fechamento dos itens abaixo.

## 1. Itens Críticos Contidos (`CRITICAL_CONTAINED = 2`, `CRITICAL_NOT_CLOSED = 2`)

| ID | Descrição | Risco Residual | Responsável / Ação Final |
| --- | --- | --- | --- |
| `AUDIT-A-CRIT-004` | Chaves privadas `services/pgsoft-h5/{,src/}server.key` permanecem no histórico Git (`2aeca27f`, `48ba2a76`) | Leitura do histórico por qualquer clone do repositório recupera chave antiga (certificado associado expirou em `2025-02-13`, `0` consumidores locais) | Dono do repositório (decidir `git filter-repo` coordenado após merge das branches e confirmar revogação de qualquer endpoint externo legado) |
| `AUDIT-A-CRIT-008` | Arcade Crash retorna `410 ARCADE_CRASH_ISOLATED` | Funcionalidade Crash permanece desligada para usuários até substituição completa pelo motor Go autoritativo | Terminal 2 / Eng. Backend + Frontend |

## 2. Itens `HIGH` e `MEDIUM` Abertos (`HIGH_REMAINING = 6`)

| ID | Status | Lacuna Objetiva | Responsável |
| --- | --- | --- | --- |
| `AUDIT-A-HIGH-001` | `PARTIALLY_FIXED` | 3 telas do Terminal B sem `x-csrf-token`; `/api/services/health` e `/api/verify` acessíveis sem sessão | Terminal B + revisão pós-merge |
| `AUDIT-A-HIGH-004` | `PARTIALLY_FIXED` | Banco compartilhado `:5438` mantém roles pré-provisionadas; `pool.go` tem `ForbidPostgresRole=false` por default sem env | Operador DB local & SRE |
| `AUDIT-A-HIGH-006` | `PARTIALLY_FIXED` | Client Player (`register-validation.ts`, `PlayerRegisterForm.tsx`) exibe/checa 6 chars enquanto PAM exige 12 (NIST SP 800-63B) | Terminal B / Player UI |
| `AUDIT-A-HIGH-007` | `PARTIALLY_FIXED` | `apps/backoffice/Dockerfile` sem lockfile; `apps/player/Dockerfile` faz `git fetch` externo no build | DevOps / CAIS |
| `AUDIT-A-HIGH-008` | `PARTIALLY_FIXED` | Saldo VCR (SQLite) e FCRED (PG) ainda separados; demos usam estado client não autoritativo | Arquitetura Backend/Frontend |
| `AUDIT-A-HIGH-009` | `CONTAINED` | Mutação de config travada fora de `test`, mas contador de risco grava JSON em `/tmp` | Backend / Observabilidade |
| `AUDIT-A-MED-001` | `PARTIALLY_FIXED` | CSP ainda contém `'unsafe-inline'` em `script-src`/`style-src` | Terminal B + SSR Proxy Nonces |
| `AUDIT-A-MED-004` | `PARTIALLY_FIXED` | 4 Dockerfiles e `compose.staging.yml` (`postgres`/`redis`) ainda sem digest `@sha256` | DevOps / CAIS |
| `AUDIT-A-MED-005` | `BLOCKED` | Bônus de indicação R$ 10 condicionado a depósito marcado `BLOCKED_LEGAL_REVIEW` | Jurídico / Compliance |
| `AUDIT-A-MED-006` | `PARTIALLY_FIXED` | SQLite sem SQLCipher/criptografia de arquivo e sem exclusão automatizada LGPD cross-store | Backend PAM / DPO |
| `AUDIT-A-MED-008` | `PARTIALLY_FIXED` | Sem WebAuthn/Passkeys nem VPN/Zero Trust/mTLS na borda admin | Infra CAIS / Segurança |
