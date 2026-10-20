# Auditoria de Segurança 06B — BFF & Integração Financial Core

Data: 2026-12-03
Escopo: `apps/backoffice` (commits `PR-T03-001` a `PR-T03-007`)
Veredito: **APPROVED_WITH_LIMITATIONS**

## 1. Ferramentas e Evidências Executadas

1. **Semgrep CLI `1.188.0`:**
   - Regras customizadas `.semgrep-pam.yml` (5 regras, incluindo `pam-forbid-next-public-secrets`): `0` findings, `0` erros em `129` arquivos.
   - Rulesets OSS `p/typescript`, `p/react`, `p/nextjs`: `0` findings, `0` erros em `129` alvos (`~100%` parsed).
2. **CodeQL:** CLI não instalado neste ambiente local (limitação registrada explicitamente).
3. **ESLint 9 / TypeScript 5.8 (`tsc --noEmit`) / Next.js Build (`71` rotas):** `0` erros, `0` warnings; fronteira `import "server-only"` validada em build sem vazamento para bundles Client.
4. **Vitest + Playwright E2E:** `7/7` arquivos (`42/42` testes passando) + `2/2` cenários E2E reais em Chrome headless.
5. **Verificação ao vivo (`http://127.0.0.1:3000`):** bind exclusivo loopback confirmado via `ss -tlnp`; login, `HttpOnly`, BOLA `403`, imutabilidade `403` e logout `200` validados sem impressão de tokens.

## 2. Controles Validados

- **Isolamento de Credenciais:** `FINANCIAL_CORE_CLIENT_API_KEY` e `FINANCIAL_CORE_ADMIN_API_KEY` existem somente em `src/lib/financial-core/*` (`import "server-only"`) e Route Handlers; ausentes do bundle Client.
- **Anti-SSRF:** `validateLoopbackBaseUrl` rejeita qualquer host fora de `127.0.0.1`, `localhost`, `::1`, `[::1]`, bloqueia `userinfo@` na URL e restringe protocolo a HTTP/HTTPS.
- **BOLA/IDOR e Menor Privilégio:** `/api/v1/pam/wallet` e `/api/v1/pam/transactions` checam `userId` / `owner_id` / `ownerId` contra `authorizeRequest(..., { resourceOwnerId })` -> `403` antes de chamar o Core; `SUPPORT` bloqueado (`403`) em reconciliação e consultas financeiras; `PLAYER` bloqueado (`403`) em `/api/v1/admin/*`.
- **Resiliência e Auditoria:** `GET`-only retry; zero fallback para saldo `0 FCRED`; toda consulta administrativa ao Core registra `ADMIN_FINANCIAL_CORE_QUERY` na trilha encadeada SHA-256 (`audit_logs`).

## 3. Limitações Residuais Conhecidas

1. Serviço real Go Financial Core em `127.0.0.1:8080` estava offline na máquina durante os testes de aceitação; validação completa dos fluxos `200 OK` ocorreu com `MOCK_FINANCIAL_CORE_OPENAPI_SERVER` baseado fielmente em `api/openapi.yaml` e `internal/ledger/types.go`.
2. CodeQL local indisponível (mitigado por Semgrep custom + OSS `p/typescript` + `p/react` + `p/nextjs`, `tsc --noEmit` estrito e 16 testes de segurança/integração adicionais).
3. Script CLI `pnpm seed` possui import `@/db` que depende de resolver tsconfig; o bootstrap runtime `getDb()` em servidor e testes semeia automaticamente o SQLite sem impacto funcional.
