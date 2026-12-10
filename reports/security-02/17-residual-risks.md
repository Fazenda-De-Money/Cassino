# 17 — Riscos Residuais e Backlog Pós-`SECURITY-02`

## 1. Bloqueios Mantidos (Proibido Reativar Nesta Etapa)
- **`services/pgsoft-h5`:** removido da árvore executável (`POST /api/pg/launch` = `410`); **PROIBIDO** reintroduzir.
- **Arcade Crash:** mantido isolado (`crash_start` / `crash_settle` = `410`).
- **Campanhas financeiras / bônus condicionados a depósito:** `BLOCKED_LEGAL_REVIEW`.
- **6 títulos `/jogos/arcade/*` sem licença/bundle local:** mantidos sob responsabilidade jurídica + Terminal B (`INT-MED-05`).

## 2. Riscos Residuais Classificados e Backlog Priorizado

| ID | Gravidade | Descrição Real Observada no `0faae93a` | Ação Recomendada Pós-Integração |
| --- | --- | --- | --- |
| `SEC02-RES-01` | **HIGH (Operacional)** | Instância PostgreSQL compartilhada `:5438` não foi alterada nesta missão (`cz_fc_monitor` e demais roles ainda podem portar credenciais anteriores fora das instâncias descartáveis). | Executar runbook (`03-role-credential-audit.md`) em janela coordenada no `:5438`. |
| `SEC02-RES-02` | **MEDIUM (Histórico)** | Histórico Git anterior a `cd391db6` e `cd9202c0` retém chaves antigas (`services/pgsoft-h5/server.key` em `48ba2a76`/`2aeca27f` e credenciais DEV em `pgsoft-h5.md`). | Considerar comprometidas; rotacionar/invalidar no domínio/infra pelo responsável autorizado (sem reescrita não autorizada de histórico). |
| `SEC02-RES-03` | **MEDIUM (Arquitetura)** | `users.mfa_secret_enc` guarda segredo TOTP em Base32 no SQLite (`0600`) sem cifragem AES-GCM nem SQLCipher; sem backup automatizado criptografado do PAM SQLite. | Cifrar coluna com chave de envelope KMS e migrar PAM para SQLCipher ou PostgreSQL com volume cifrado (`14-storage-privacy.md`). |
| `SEC02-RES-04` | **MEDIUM (Rede/Admin)** | Backoffice separado por origem e MFA, mas sem VPN/Zero Trust, WebAuthn/Passkeys nem mTLS entre BFF e serviços Go fora de loopback. | Implementar VPN/Zero Trust + mTLS + WebAuthn antes de qualquer exposição além de `127.0.0.1` (`13-admin-isolation.md`). |
| `SEC02-RES-05` | **LOW** | `COMMON_WEAK_PASSWORDS` (`argon2.ts:3-25`) tem 22 entradas — `password1234` falha (`400`), mas `password123456` passou (`201`) durante teste ao vivo (`AUTH-02`). Impede declarar conformidade NIST SP 800-63B integral. | Incorporar dicionário offline top-10k de senhas vazadas mantendo o contrato `12..128` chars. |
| `SEC02-RES-06` | **LOW** | `apps/backoffice/src/app/api/v1/auth/logout/route.ts:7` exige access token ativo; quando o access expirou mas o refresh existe, o logout devolve `401` e revoga apenas os cookies no cliente. | Permitir revogação explícita da família via `igc_*_refresh` quando o access estiver expirado + CSRF/Origin válidos. |
| `SEC02-RES-07` | **LOW** | `admin-service.ts:22-40`: `?search=` em `listUsersAdmin` permite busca `LOWER(u.email) LIKE ?` a operadores sem `admin:users:read_pii` (oráculo de e-mail parcial). | Condicionar filtro por `u.email` à posse de `admin:users:read_pii`. |
| `SEC02-RES-08` | **LOW** | `sim-report-client.ts:60,114,281,389` ainda citam `127.0.0.1:8081`/`:8181` em mensagens de erro de rotas autenticadas (`/api/rounds/[id]/player-view`, `/api/simulations/*`). | Generalizar mensagens de erro internas no BFF antes de staging remoto. |
| `SEC02-RES-09` | **LOW (Containers)** | Dockerfiles Go (`services/financial-core/Dockerfile`, `deploy/cais/Dockerfile.*`), `infra/Dockerfile.payments` e `compose.staging.yml` usam tags mutáveis (`alpine:3.21`, `golang:1.26-alpine`, `postgres:17-alpine`, `redis:7-alpine`) sem `@sha256`. | Pinar todas as imagens base por digest `@sha256:...` e definir TTL/rate-limit dedicado em `POST /api/verify`. |
| `SEC02-RES-10` | **LOW (CSP / Legado)** | `script-src 'unsafe-inline'` (`INT-LOW-03`); servidor legado `Cassino-design-lab` ativo na `:3700` (`PID 80483`) aguardando ok de encerramento; `CodeQL`, `ZAP`, `pg_prove`, `squawk` não executados. | Migrar CSP para nonces com TB; autorizar `kill -TERM 80483`; executar DAST/SAST restantes em CI dedicado. |
