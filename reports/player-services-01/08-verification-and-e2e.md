# 08 — Verificações Automatizadas, E2E, Acessibilidade e Performance

## 1. Qualidade Estática e Builds de Produção
- `npm --prefix apps/backoffice run typecheck`: `0` erros.
- `npm --prefix apps/backoffice run lint`: `0` erros (`11` warnings preexistentes).
- `npm --prefix apps/backoffice run build`: `82/82` rotas compiladas (inclui `/backoffice/support`).
- `npm --prefix apps/player run typecheck`: `0` erros.
- `npm --prefix apps/player run lint`: `0` erros.
- `npm --prefix apps/player run build`: `91/91` rotas compiladas (inclui `/account/support/new`, `/account/support/[id]`).

## 2. Suítes Vitest
- **Backoffice (`npm --prefix apps/backoffice run test`):** `17` arquivos passaram (`76 passed | 3 skipped`, `79` total — os `3` skipped pertencem a `financial-core-live.test.ts` quando o daemon financeiro externo não está ativo).
- **Player (`npm --prefix apps/player run test`):** `62/62` arquivos, `227/227` testes passaram (inclui `player-services-01.test.tsx`, `prefs-identity-isolation.test.ts`, `auth-session-and-avatar.test.tsx` e `bundle-secrets.test.ts`).

## 3. E2E Full-Stack em Navegador Real (`127.0.0.1:3922` e `127.0.0.1:3923`)
Script executado no Chrome real (`/usr/bin/google-chrome`, `--no-sandbox`) com persistência no banco `/tmp/player-services-01-pam.db`:
- `avatar-upload-reload`: `PASS` (rejeitou `.svg` no picker, salvou PNG como WebP, persistiu após reload).
- `preferences-server-sync`: `PASS` (alternou tema, exibiu `Sincronizado na conta` e manteve após reload).
- `player-support-create-and-attachment`: `PASS` (rejeitou `.svg`, abriu chamado `6e03719b-987e-4831-b79b-945b175c4f71` com anexo PNG em `UNSCANNED_NO_LOCAL_AV`).
- `backoffice-mfa-support-reply-internal-note`: `PASS` (login admin com MFA TOTP, nota interna `NOTA_INTERNA_CONFIDENCIAL_BO` + resposta pública).
- `player-notifications-and-ticket-lifecycle`: `PASS` (notificação `SUPPORT_REPLY` exibida e marcada como lida, nota interna ausente no HTML do Player, encerramento e reabertura executados).
- `cross-user-ownership-isolation`: `PASS` (`player.beta` bloqueado ao abrir protocolo de `player.alpha`).
- `password-recovery-review`: `PASS` (`/recover` acionado com resposta neutra e registro em `simulated_email_outbox`).

## 4. Acessibilidade (`axe-core` — 10 Viewports)
- Viewports testados: `desktop-1280x800`, `desktop-1440x900`, `tablet-768x1024`, `mobile-390x844-support`, `mobile-360x800-new`, `mobile-430x932-prefs`, `mobile-320x568-notif`, `desktop-support-new`, `mobile-390x844-bo-support`, `desktop-1440x900-bo-support`.
- Resultado: **`0` violações `critical` ou `serious`** em todas as 10 execuções.

## 5. Performance Mobile (`390x844`, 4x CPU, Fast 3G, 5 amostras/rota)
| Rota | Amostras (ms) | Mediana (ms) | Meta |
| --- | --- | --- | --- |
| `/` | `1264, 1356, 1416, 1352, 1412` | **1356 ms** | `<= 2500 ms` |
| `/catalog` | `1576, 1560, 1564, 1572, 1564` | **1564 ms** | `<= 2500 ms` |
| `/login` | `936, 904, 1240, 1240, 1240` | **1240 ms** | `<= 2500 ms` |
