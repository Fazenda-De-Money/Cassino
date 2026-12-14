# 17 — Regressão de Segurança (14 Controles OWASP ASVS)

Matriz detalhada em `security-regression.json`:
- **PASS (11):** 01-XSS, 02-IDOR/BOLA, 03-Admin Access Control, 04-Client-Side Secrets (`bundle-secrets.test.ts`), 06-Mass Assignment, 07-Server-Side Integrity (`security-balance-contract.test.ts`), 08-Payment Boundary (`REAL_MONEY_ENABLED=false`), 09-Replay/Idempotency (`aviador-bff.test.ts`), 10-Input Validation (`register-validation.test.ts`), 11-Auth Abuse (`register-guard.test.ts` / `pam-proxy-auth.test.ts`), 12-SQL Injection Prevention, 14-File Upload Security (`player-services-01.test.tsx`).
- **NOT_APPLICABLE (1):** 05-Prompt Injection (produto sem LLM integrado).
- **BLOCKED (1):** 13-Secret Exposure in Git (delta limpo; histórico antigo com 125 achados e rotação `:5438` permanecem bloqueados aguardando janela operacional autorizada pelo proprietário).
