# 07 — Sessão e carteira

- `resetIdentitySession` remove `["wallet"]` e `["pam"]` e invalida a sessão. É chamado em login, MFA, cadastro, logout e "sair deste dispositivo".
- A chave da carteira passou a ser `["wallet", ownerId]`, com `enabled` apenas quando há identidade.

| Caso | Resultado |
|---|---|
| A → logout → header de visitante (sem carteira) | E2E-11 OK |
| Conta B não vê o saldo de A (A "0,00 FCRED", B "Indisponível") | E2E-12 OK |
| Sessão expirada → shell visitante, sem saldo antigo | E2E-13 OK |
| A lê a carteira de outro owner (`?ownerId=`) | 403 (WAL-02, E2E-08) |
| Replay de cookie após logout (`/me`, carteira, rodada) | 401 (SESS-07..09) |
| Falha do FC | estado "Indisponível"/"Erro no saldo", nunca "R$ 0,00" (teste unitário `wallet-header`) |

- Fonte autoritativa: `FINANCIAL_CORE_PG`, via `GET /api/wallet`. O localStorage nunca é fonte contábil.
- O depósito continua apenas demonstrativo: botão final desabilitado, sem QR/PIX (E2E-07).
