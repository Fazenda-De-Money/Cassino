# 07 — Autenticação e Recuperação Local (Player + Backoffice)

- Telas `/login`, `/register`, `/recover` (Player) e `/login`, `/recover` (Backoffice) migradas para fundo grafite `#121212` com iluminação bronze localizada, cartão fosco com borda bronze e CTA bronze de alto contraste.
- Preservados integralmente: PAM, MFA TOTP, WebAuthn, CSRF, rate limit, blocklist ampliada (`esmeraldabet` + `nobrebet`), proteção contra enumeração e expiração/revogação de tokens.
- **SMTP local (Mailpit `:18995/:18996`):** validado live em `live-checks.json` com remetente `NobreBet Local <no-reply@nobrebet.local>` e assunto contendo `NobreBet`, sem saída externa e sem exposição de token.
