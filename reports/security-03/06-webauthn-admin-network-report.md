# Relatório de PoC WebAuthn Admin e Rede Privada — RR-04

## 1. PoC WebAuthn / Passkeys para Operadores Admin
- **Componentes entregues:**
  - Tabelas em `schema.ts`: `admin_webauthn_credentials` (`credential_id` UNIQUE, `public_key_jwk`, `algorithm`, `sign_count`, `revoked_at`) e `webauthn_challenges` (`purpose` CHECK `REGISTER|AUTHENTICATE`, `challenge` UNIQUE, `expected_origin`, `expected_rp_id`, `used_at`).
  - Verificador criptográfico `src/lib/security/webauthn.ts` (CBOR estrito + COSE `ES256/-7` e `RS256/-257`, validação de `rpIdHash`, flags `UP`+`UV`, assinatura `crypto.verify("sha256")`, contador anti-clonagem `signCount`).
  - Serviço e 5 rotas sob `authorizeRequest({ requireAdmin: true })` (CSRF + Origin + MFA TOTP ativos mantidos intactos): `/api/v1/admin/webauthn/{credentials,register/options,register/verify,authenticate/options,authenticate/verify}`.
- **Garantias verificadas (`webauthn-admin-poc.test.ts` + Chrome CDP CTAP2):**
  - Challenges consumidos fora da transação de verificação (`used_at` atômico) impedindo reutilização após tentativa inválida.
  - IP literal rejeitado (`400 WEBAUTHN_DOMAIN_REQUIRED`) conforme W3C WebAuthn L2; requer `localhost`, `admin.localhost` ou `ADMIN_ORIGIN` autorizado.
  - `PLAYER` bloqueado (`403`); replay de challenge bloqueado (`401`); `signCount` regressivo bloqueado (`403`); `origin` inválido bloqueado (`403`).
  - **Chrome Headless CDP Virtual Authenticator (`ctap2`/`internal` em `http://localhost:19300`):** `navigator.credentials.create()` -> `201`; `navigator.credentials.get()` -> `200 { verified: true, totpPreserved: true, signCount: 2 }`.

## 2. PoC mTLS Efêmero e Limite Arquitetural (PoC != Produção)
- **Teste mTLS local em `/tmp` (TLS via `openssl` + `https.createServer({ requestCert: true, rejectUnauthorized: true })`):**
  - Cliente com certificado assinado pela CA confiável: `200 {"ok":true,"cn":"admin-operator-01"}`.
  - Cliente sem certificado: rejeitado (`ERR_SSL_TLSV13_ALERT_CERTIFICATE_REQUIRED`).
  - Cliente com CA estranha: rejeitado no handshake TLS (`ECONNRESET`).
  - Material criptográfico descartável removido imediatamente após execução (zero chaves no Git).
- **Fronteira clara de ambiente (`ADMIN_NETWORK_STATUS`):** WebAuthn e mTLS locais provam o controle aplicativo/TLS, **não** constituem proteção de rede operacional. Produção exige VPN/Zero Trust Access, Cloudflare/ingress com mTLS terminando fora da rede pública, segregação de DNS/host (`admin.*`) e política completa de failover/revogação de passkeys — nada de DNS/Cloudflare/CAIS foi alterado nesta missão.
