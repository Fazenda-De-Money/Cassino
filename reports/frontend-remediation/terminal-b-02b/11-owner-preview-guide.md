# 11 — Guia de Revisão Local do Proprietário

## URLs de Preview Ativas (`127.0.0.1` Loopback Apenas)

1. **Hub Temporário de Revisão (`/review/frontend-02`):** `http://127.0.0.1:3524/review/frontend-02`
   - Servido pelo processo isolado `/tmp/f02b-review-server.mjs` **fora** de `apps/player/` e **fora** do build distribuível `.next`.
   - Contém links diretos para Home, Conta, Configurações, Notificações, Carteira, Favoritos, Recentes, Catálogo, Preloader e Backoffice, com status funcional explícito de cada módulo e zero credenciais embutidas.
2. **Player Preview:** `http://127.0.0.1:3522/`
3. **Backoffice Preview:** `http://127.0.0.1:3523/login`

## 19 Screenshots Capturados (`reports/frontend-remediation/terminal-b-02b/screenshots/`)

1. `01-home-desktop.png` — Home canônica desktop (`1440x900`)
2. `02-home-mobile.png` — Home canônica mobile (`390x844`, `0px` overflow)
3. `03-account.png` — Minha Conta (`/account` sem crash)
4. `04-preferences.png` — Preferências (`/account/preferences`, idioma PAM + badges Local)
5. `05-security.png` — Segurança (`/account/security` sem crash)
6. `06-notifications.png` — Notificações (`/account/notifications` sem spam)
7. `07-wallet-open.png` — `WalletHeader` dropdown aberto (`WALLET_UNAVAILABLE`, sem `R$ 0,00` falso)
8. `08-deposit-ui.png` — Interface visual de depósito (`/wallet/deposit`, pagamentos desativados)
9. `09-favorites.png` — `/favorites`
10. `10-recent.png` — `/recent`
11. `11-catalog.png` — Catálogo oficial `/catalog`
12. `12-preloader.png` — Preloader 3D da ficha (`/design-lab/preloader`)
13. `13-backoffice-login.png` — Backoffice Login + MFA (`/login`)
14. `14-backoffice-dashboard.png` — Dashboard operacional PAM (`/backoffice`)
15. `15-backoffice-users.png` — Usuários com e-mail mascarado (`/backoffice/users`)
16. `16-backoffice-content.png` — CMS Preview Local Isolado (`/backoffice/content`)
17. `17-backoffice-reports.png` — Relatórios PAM + Preview Sintético 10 KPIs (`/backoffice/reports`)
18. `18-backoffice-catalog.png` — Catálogo Administrativo Classificado + R$10 bloqueado (`/backoffice/catalog`)
19. `19-owner-review-hub.png` — Hub de revisão `/review/frontend-02` (`127.0.0.1:3524`)
