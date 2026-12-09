# 13 — E2E full-stack (28/28)

Playwright (Chrome) com UI real, PAM real e FC real. Usa dados sintéticos e não faz nenhuma operação monetária.

| Vídeo | Fluxo |
|---|---|
| `videos/01-cadastro-login-conta.webm` | cadastro → carteira FC → menu demonstrativo → conta → depósito visual |
| `videos/02-login-preferencias-logout-troca-de-conta.webm` | login com `next` → logout pela UI → troca de conta |
| `videos/03-sessao-expirada.webm` | expiração → shell visitante → novo login |
| `videos/04-backoffice-mfa.webm` | jogador recusado → admin + TOTP → módulos |
| `videos/05-navegacao-canonica-e-retorno.webm` | catálogo/favoritos/recentes → demo → refresh → retorno; rotas bloqueadas |

| ID | Fluxo | OK | Detalhe |
|---|---|---|---|
| E2E-01 | cadastro cria sessão real (PAM) | ✅ | /api/auth/me=200 |
| E2E-02 | carteira sintética zero provisionada para A (FC descartável) | ✅ | status 201 |
| E2E-03 | WalletHeader autenticado mostra saldo lido do Financial Core | ✅ | header="0,00 FCRED" |
| E2E-04 | menu da carteira rotula saldo como demonstrativo, sem dinheiro real | ✅ | texto do menu verificado |
| E2E-05 | Escape fecha a carteira e devolve o foco | ✅ | foco no gatilho |
| E2E-06 | Minha conta carrega no shell canônico autenticado | ✅ | http://127.0.0.1:3622/account |
| E2E-07 | depósito continua só demonstrativo (botão final desabilitado, sem QR/PIX real) | ✅ | botão desabilitado |
| E2E-08 | A tenta ler carteira de outra identidade pela UI (fetch) | ✅ | status 403 |
| E2E-09 | login de A redireciona para Preferências (next validado) | ✅ | http://127.0.0.1:3622/account/preferences |
| E2E-10 | logout encerra a sessão de A | ✅ | /api/auth/me=401 |
| E2E-11 | após logout (UI) não há carteira no header | ✅ | header de visitante |
| E2E-12 | conta B não vê saldo/identidade de A (B sem carteira provisionada) | ✅ | A="0,00 FCRED" B="Indisponível" |
| E2E-13 | sessão expirada: shell volta ao estado visitante, sem saldo antigo | ✅ | ctas=3 carteira=0 url=http://127.0.0.1:3622/account |
| E2E-14 | novo login após expiração volta para a conta | ✅ | http://127.0.0.1:3622/account |
| E2E-15 | jogador comum é recusado no Backoffice | ✅ | Contas de jogador não podem acessar o Backoffice. |
| E2E-16 | admin entra só após TOTP | ✅ | http://127.0.0.1:3623/backoffice |
| E2E-BO/backoffice/users | Backoffice /backoffice/users renderiza autenticado | ✅ | Esmeralda Bet · Console Administrativo |
| E2E-BO/backoffice/content | Backoffice /backoffice/content renderiza autenticado | ✅ | Esmeralda Bet · Console Administrativo |
| E2E-BO/backoffice/reports | Backoffice /backoffice/reports renderiza autenticado | ✅ | Esmeralda Bet · Console Administrativo |
| E2E-BO/backoffice/catalog | Backoffice /backoffice/catalog renderiza autenticado | ✅ | Esmeralda Bet · Console Administrativo |
| E2E-17 | UI de usuários mascara e-mails (maskEmail) | ✅ | e-mail completo de A ausente da UI |
| E2E-18 | Backoffice 404 real | ✅ |  |
| E2E-19 | catálogo → demo → voltar ao catálogo filtrado | ✅ | http://127.0.0.1:3622/catalog?cat=slots |
| E2E-20 | favoritos → demo → voltar | ✅ | http://127.0.0.1:3622/favorites |
| E2E-21 | recentes → demo → refresh → voltar | ✅ | http://127.0.0.1:3622/recent |
| E2E-22 | /jogos/pg mostra estado indisponível, sem iframe | ✅ | Integrações externas — Indisponíveis← voltar para a galeria principalOs 10 títul |
| E2E-23 | Player /admin = 404 | ✅ | 404 |
| E2E-24 | /design-lab (prévias com fixtures) indisponível no build de produção | ✅ | status 404 — INT-MED-03 |
