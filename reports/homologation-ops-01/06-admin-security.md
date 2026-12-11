# 06 — Segurança Administrativa (`WebAuthn` & Arquitetura de Rede Privada)

## 1. WebAuthn Operacional Local (`commit 476849b4`)

- **Backend:** `revokeAdminWebAuthnCredential` em `webauthn-service.ts`, endpoint `DELETE /api/v1/admin/webauthn/credentials/[id]` (exige sessão admin, CSRF e justificativa >= 8 chars), `GET /credentials` atualizado para `{ operationalLocal: true, networkZeroTrustPending: true, totpPreserved: true, pocOnly: false }`.
- **Frontend:** `apps/backoffice/src/components/settings/WebAuthnSecurityPanel.tsx` montado em `/backoffice/settings` (cadastro, teste de asserção e revogação via modal Maker/auditoria).
- **Evidências:**
  - `webauthn-admin-poc.test.ts`: registro de 2º autenticador P-256, autenticação, revogação do 1º, bloqueio imediato do revogado (`403`), continuidade do 2º, bloqueio de replay/clone/origin/RP ID incorreto/challenge expirado e `mfa_enabled=1` (TOTP preservado).
  - Chrome CDP CTAP2 em `http://localhost:4223/backoffice/settings`: 2 chaves virtuais cadastradas, asserção validada (`signCount` incremental), revogação via UI com justificativa e TOTP mantido.

## 2. Arquitetura Documentada de Acesso Privado (Não Aplicada em Infraestrutura Externa)

- **Estado atual:** bind estrito em `127.0.0.1`; Cloudflare, CAIS e DNS permanecem inalterados. **Proibido declarar proteção operacional de rede com base apenas no PoC mTLS `/tmp`.**
- **Arquitetura alvo para publicação privada:**
  1. Remover exposição pública direta de `:4223` atrás de **VPN WireGuard** ou **Cloudflare Access / Zero Trust** com políticas por grupo + dispositivo gerenciado.
  2. Exigir **mTLS na borda** (certificados cliente assinados por CA privada interna com rotação <= 90 dias e CRL/OCSP) verificando cabeçalho TLS antes do console Backoffice.
  3. Manter **MFA TOTP + WebAuthn obrigatório** no PAM mesmo após túnel privado/Zero Trust (defesa em profundidade).
