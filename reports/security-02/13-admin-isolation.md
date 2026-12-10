# 13 — Isolamento Administrativo e Arquitetura Alvo (`Zero Trust / WebAuthn / mTLS`)

## 1. Controles Atuais Verificados (`0faae93a`)
- **Aplicações e builds independentes:** `apps/player` (`Next.js 16.5.1`) e `apps/backoffice` (`Next.js 16.5.0`) compilam e executam em processos e origens distintos (`PLAYER_ORIGIN` vs `ADMIN_ORIGIN`).
- **Remoção total de rotas admin no Player:**
  - `GET /admin` no Player retorna **404** (`ADM-PL-1`, `E2E-PL-ADMIN-404`).
  - `GET /api/admin/risk` no Player retorna **404** (`ADM-PL-2`).
  - Gitleaks nos chunks de build de `apps/player/.next` confirmou zero rotas administrativas, PINs ou segredos embarcados no cliente público.
- **Isolamento de sessão e escopo:**
  - Cookies com nomes e escopos disjuntos (`cz_player_*` vs `igc_admin_*`), segredos JWT configuráveis por contexto (`IGC_PLAYER_JWT_SECRET` vs `IGC_ADMIN_JWT_SECRET`).
  - Cookie de Player no Backoffice admin retorna **401** (`BO-07`); cookie Admin no Player `/api/auth/me` retorna **401/403** (`BO-08`); jogador tentando autenticar no login Backoffice retorna **403** (`BO-09`).
  - MFA TOTP obrigatório no login admin (`IGC_ENFORCE_ADMIN_MFA=true`) + MFA step-up nas rotas críticas (`permissions`, `verifications`, `approvals`, `?revealEmail=true`).
  - RBAC + Maker-Checker com teto estático (`232c7afa`): `ROLE_PERMISSION_UPDATE` só aprova papéis estritamente subordinados ou por `SUPER_ADMIN`; `admin:permissions:write` travado em `SUPER_ADMIN`.

## 2. Arquitetura Alvo para Exposição Não-Local (Backlog Obrigatório)
Não confiar em host ou URL administrativa apenas obscura. Antes de sair de `127.0.0.1`:
1. **Rede / Zero Trust / VPN:** Backoffice (`:3000` / `admin.*`) acessível apenas via túnel privado (WireGuard/VPN) ou Cloudflare Access / Zero Trust com política de dispositivo gerenciado e mTLS obrigatório no proxy reverso antes de atingir o container `next-server`.
2. **mTLS BFF → Financial Core / Services:** em vez de confiar somente em loopback e `X-API-Key`/Bearer HS256, emitir certificados de cliente por serviço (`bo-bff.crt`, `game-engine.crt`) assinados por CA interna com validação mTLS no Nginx/Envoy ou listener TLS do Go.
3. **WebAuthn / Passkeys + Reautenticação:** evoluir o segundo fator administrativo de TOTP para WebAuthn/FIDO2 resistente a phishing (`@simplewebauthn/server`), exigindo nova assinatura recente (`auth_time <= 5 min`) para ações sensíveis (alteração de RBAC, settings e revisão PII).
4. **PoC Local Planejada:** adicionar verificação de header de proxy mTLS verificado (`X-SSL-Client-Verify: SUCCESS` em rede privada confiável) e endpoint WebAuthn em etapa dedicada pós-integração, sem tocar DNS/Cloudflare nem CAIS nesta missão.
