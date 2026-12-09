# 12 — Bateria HTTP de segurança (52/52)

Contra a stack loopback, com Origin e `Sec-Fetch-Site` reais. Evidência: `evidence/http-security-smoke.json`.

| ID | Caso | Esperado | Obtido | OK |
|---|---|---|---|---|
| AUTH-01 | cadastro com senha de 11 caracteres | 400 | 400 | ✅ |
| AUTH-02 | cadastro com senha da blocklist | 400 | 400 | ✅ |
| AUTH-03 | cadastro com frase-passe (sem maiúscula/dígito) | 200/201 | 201 | ✅ |
| AUTH-04 | cookies cz_player_* host-only (sem Domain) e access HttpOnly | sim | sim | ✅ |
| AUTH-05 | cadastro com frase-passe Unicode | 200/201 | 201 | ✅ |
| AUTH-06 | cadastro com Origin externo | 403 | 403 | ✅ |
| SESS-01 | /api/auth/me conta A | 200 | 200 | ✅ |
| SESS-02 | identidades A e B distintas | distintas | distintas | ✅ |
| SESS-03 | /api/auth/me sem sessão | 401/403 | 401 | ✅ |
| SESS-04 | /api/auth/me com token inválido | 401/403 | 401 | ✅ |
| WAL-01 | GET /api/wallet conta A (leitura) | 200 | 200 | ✅ |
| WAL-02 | A lendo carteira de B (BOLA) | 403 | 403 | ✅ |
| WAL-03 | GET /api/wallet sem sessão | 401 | 401 | ✅ |
| WAL-04 | A lendo perfil PAM de B | 403 ou perfil próprio | 403 | ✅ |
| WAL-05 | resposta da carteira sem detalhes internos (IP/porta/segredo) | limpa | limpa | ✅ |
| CSRF-ROUND-1 | /api/play/round sessão + CSRF válido | não 401/403 | 200 | ✅ |
| CSRF-ROUND-2 | /api/play/round sem sessão (com cookie+header CSRF iguais) | 401 | 401 | ✅ |
| CSRF-ROUND-3 | /api/play/round sem x-csrf-token | 403 | 403 | ✅ |
| CSRF-ROUND-4 | /api/play/round x-csrf-token divergente | 403 | 403 | ✅ |
| CSRF-ROUND-5 | /api/play/round Origin externo | 403 | 403 | ✅ |
| CSRF-ROUND-6 | /api/play/round Sec-Fetch-Site cross-site sem Origin | 403 | 403 | ✅ |
| CSRF-ARCADE-1 | /api/play/arcade sessão + CSRF válido | não 401/403 | 200 | ✅ |
| CSRF-ARCADE-2 | /api/play/arcade sem sessão (com cookie+header CSRF iguais) | 401 | 401 | ✅ |
| CSRF-ARCADE-3 | /api/play/arcade sem x-csrf-token | 403 | 403 | ✅ |
| CSRF-ARCADE-4 | /api/play/arcade x-csrf-token divergente | 403 | 403 | ✅ |
| CSRF-ARCADE-5 | /api/play/arcade Origin externo | 403 | 403 | ✅ |
| CSRF-ARCADE-6 | /api/play/arcade Sec-Fetch-Site cross-site sem Origin | 403 | 403 | ✅ |
| BLK-01 | crash_start (Arcade Crash isolado) | 410 | 410 | ✅ |
| BLK-02 | POST /api/pg/launch (PG Soft em quarentena) | 410 | 410 | ✅ |
| ADM-/admin | Player GET /admin | 404 | 404 | ✅ |
| ADM-/api/admin/risk | Player GET /api/admin/risk | 404 | 404 | ✅ |
| ADM-/api/admin/risk/config | Player GET /api/admin/risk/config | 404 | 404 | ✅ |
| BO-01 | login admin com senha errada | 401 | 401 | ✅ |
| BO-02 | login admin exige MFA | mfaRequired | mfaRequired | ✅ |
| BO-03 | MFA com código errado | 401/400 | 401 | ✅ |
| BO-04 | MFA TOTP válido | 200 | 200 | ✅ |
| BO-04b | replay do mesmo código TOTP em novo desafio | 401 | 401 | ✅ |
| BO-05 | admin lista usuários | 200 | 200 | ✅ |
| BO-06 | API admin de usuários (autenticada com MFA) retorna e-mail completo; mascaramento só na UI | documentar | e-mail completo na API | ✅ |
| BO-07 | cookie de Player no admin do Backoffice | 401 | 401 | ✅ |
| BO-08 | token de admin usado no Player /api/auth/me | 401/403 | 401 | ✅ |
| BO-09 | jogador tenta login administrativo | recusado ou sem acesso | 403 | ✅ |
| AUTH-07 | troca para senha de 10 caracteres | 400 | 400 | ✅ |
| SESS-05 | logout sem CSRF | 403 | 403 | ✅ |
| SESS-05b | logout recusado (403) não revoga e não deveria apagar cookies | cookies mantidos | cookies mantidos | ✅ |
| SESS-06 | logout com CSRF | 200/204 | 200 | ✅ |
| SESS-07 | replay do cookie após logout | 401/403 | 401 | ✅ |
| SESS-08 | replay de cookie + CSRF em rodada após logout | 401 | 401 | ✅ |
| SESS-09 | replay de cookie na carteira após logout | 401 | 401 | ✅ |
| RES-01 | /api/services/health sem sessão expõe topologia? | documentar | 200 | ✅ |
| RES-02 | /api/verify com Origin externo | 403 | 403 | ✅ |
| RES-03 | /api/verify payload inválido | 400 | 400 | ✅ |

- Itens documentais: BO-06 (e-mail completo na API admin → INT-MED-01) e RES-01 (`/api/services/health` expõe topologia sem sessão; aceito só em loopback, AUDIT-A-HIGH-001).
