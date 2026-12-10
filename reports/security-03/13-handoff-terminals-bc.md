# Handoff Sanitizado para Terminais B e C — SECURITY-03

## 1. Artefatos Contratuais e Base Integrada
- **Branch de origem:** `security/mission-03-privacy-infrastructure` (`CODE_HEAD = 055904b72756ea14f81f5a49546db1c09ff82a64`).
- **Contrato completo:** `reports/security-03/02-integration-contract.md` e `reports/security-03/01-permission-manifest.json` (`SECURITY_BASELINE_VERSION = 2`, 39 permissões, 142 grants mínimos).
- **Invariante:** Terminais B (Suporte, Preferências, Notificações) e C (CMS, Analytics) **não** precisam editar `rbac.ts`, `bootstrap.ts`, `guard.ts` ou `approval_requests`.

## 2. Requisitos Obrigatórios para B e C na Integração
1. **Permissões exatas:** usar as 12 novas strings registradas (`admin:content:{read,write,publish,archive}`, `admin:analytics:{read,export}`, `admin:support:{read,assign,reply,close}`, `pam:preferences:write`, `pam:notifications:read`).
2. **Auth & CSRF:** chamadas BFF Player usam escopo `PLAYER` (`x-corezero-internal-client: player-bff` + `PAM_INTERNAL_BFF_SECRET`) e `resourceOwnerId`; chamadas Admin usam escopo `ADMIN`, cookie `cz_admin_*`, `x-csrf-token` e MFA TOTP obrigatório.
3. **Ambiente Backoffice em `NODE_ENV=production`:** definir `IGC_MFA_ENCRYPTION_KEYS` (`keyId:64hex,...`) + `IGC_MFA_ACTIVE_KEY_ID` (falha fechada se ausente!). Bancos legados com plaintext executam `pnpm mfa:migrate` antes do start.
4. **CSP Nonce (`RR-08`):** Backoffice e Player aplicam `script-src 'self' 'nonce-...' 'strict-dynamic'`. Não adicionar tags `<script>` inline sem `nonce` nem chamadas `connect-src`/`img-src` para origens externas não aprovadas.
5. **WebAuthn Admin PoC & Privacidade:** rotas `/api/v1/admin/webauthn/*`, `/api/v1/pam/privacy/export`, `/api/v1/admin/privacy/anonymize` e `/api/v1/admin/privacy/retention-preview` já expostas e isoladas para consumo controlado sem conflito com módulos de B/C.
6. **Permanecem bloqueados:** PGSoft H5 removido, Arcade Crash desativado, campanhas financeiras com depósito `BLOCKED_LEGAL_REVIEW`, `REAL_MONEY_ENABLED=false`.
