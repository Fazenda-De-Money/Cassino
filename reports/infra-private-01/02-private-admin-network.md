# 02 — Perímetro Privado Administrativo (`IMPLEMENTED_LOCAL`)

- **Classificação real:** `IMPLEMENTED_LOCAL` e `VERIFIED_LOCAL` em `127.0.0.1`.
- **Limitação explícita:** **NÃO equivale** a VPN (WireGuard/OpenVPN), Cloudflare Access/Zero Trust, CAIS ou isolamento L3 de produção (`OWNER_ACTION_REQUIRED` / `EXTERNAL_DEPENDENCY`).

## 1. Arquitetura Implementada

1. **Separação de listeners e upstream isolado:**
   - Listener externo de homologação administrativa: `https://127.0.0.1:4423` (`scripts/ops/admin-mtls-proxy.mjs`).
   - Listener backend Next.js isolado: `http://127.0.0.1:14423`.
   - Listener público do Player preservado em `http://127.0.0.1:4422` (comunicação servidor-a-servidor para o PAM via `x-corezero-internal-service: player-bff` autenticada por HMAC).
2. **Proxy Reverso mTLS Local (`scripts/ops/admin-mtls-proxy.mjs`):**
   - TLS mínimo `TLSv1.3` com `requestCert: true` e `rejectUnauthorized: true`.
   - PKI local em `$S/pki` gerado por `scripts/ops/gen-local-mtls-pki.sh` (`chmod 600` em chaves privadas): CA dedicada, certificado servidor com SAN `127.0.0.1`/`localhost`, certificado válido `ops-admin-local`, certificado revogado `ops-admin-revoked` e CA externa `rogue-ca`/`rogue-client`.
   - Remoção prévia de cabeçalhos `x-corezero-admin-proxy-auth`, `x-corezero-mtls-subject` e `x-corezero-mtls-fingerprint` antes de injetar valores assinados para o upstream.
   - Verificação dinâmica de CRL JSON local (`revoked-serials.json`), retornando HTTP `403 CERT_REVOKED`.
3. **Enforcement fail-closed no Backend (`apps/backoffice`):**
   - `apps/backoffice/src/lib/security/private-admin-perimeter.ts` executa em Node.js e Edge (`src/proxy.ts`), usando comparação constant-time.
   - Integrado em `src/proxy.ts`, `src/lib/security/guard.ts` (com trilha de auditoria `ADMIN_PERIMETER_BYPASS_BLOCKED`), `/api/v1/auth/login`, `/api/v1/auth/mfa/verify` e `/api/v1/auth/refresh`.
   - TOTP, WebAuthn e RBAC preservados sem enfraquecimento ou bypass de MFA.

## 2. Evidência Ao Vivo (`verify-private-admin.mjs` — `PRIVATE_ADMIN_OK`)

| Cenário Testado | Resultado Observado |
|---|---|
| `GET https://127.0.0.1:4423/login` (cert válido) | `200` |
| Login + TOTP + `GET /api/v1/admin/users?limit=5` (mTLS válido) | `200` |
| `GET /api/v1/admin/webauthn/credentials` (mTLS válido) | `200` |
| Conexão sem certificado cliente | Rejeitada no handshake (`ERR_SSL_TLSV13_ALERT_CERTIFICATE_REQUIRED`) |
| Certificado assinado por `rogue-ca` | Rejeitado (`ECONNRESET`) |
| Certificado listado em `revoked-serials.json` | `403 CERT_REVOKED` |
| Acesso direto `:14423` (`/login`, `/backoffice`, `/api/v1/admin/users`, headers spoofed) | `403` em todos os 4 vetores |
| Player `:4422` (`/` e `POST /api/auth/login` via BFF) | `200` em ambos |
