# 07 — Leitura da carteira demonstrativa (FCRED)

| Verificação | Evidência | Resultado |
|---|---|---|
| Testes live FC ↔ Backoffice (`RUN_LIVE_FC_TESTS=1`, FC :18640 com escopos e JTI) | `financial-core-live.test.ts` | 3/3 PASS |
| Carteira sintética zero provisionada e lida pelo Player | E2E-02/03 | PASS |
| Menu rotula saldo como demonstrativo, sem dinheiro real; depósito só demonstrativo (botão final desabilitado, sem QR/PIX real) | E2E-04/07 | PASS |
| Isolamento: A tenta ler carteira de outra identidade (UI e HTTP) | E2E-08, WAL-02 | negado |
| Troca de conta: B não vê saldo/identidade de A; após logout não há carteira; sessão expirada volta a visitante sem saldo antigo | E2E-11/12/13 | PASS |
| Cache por identidade (`["wallet", ownerId]`) + `resetIdentitySession` | código + E2E | preservado |
| Estados no header: carregando, valor longo (9.999.999.999.999,99), indisponível, erro, em 320/390/1366 px; sem overflow, sem corte, sem "R$" | `evidence/wallet-states-ui.json` | 12/12 |
| Ocultar saldo | teste unitário `wallet-header` + E2E | PASS |

- **Fixture:** os estados "carregando/longo/erro" usam resposta interceptada **somente no navegador**. Nenhuma operação monetária, depósito, saque ou crédito foi executado; o FC recebeu apenas leituras.
- **WALLET_READ_STATUS = VERIFIED_FCRED_SYNTHETIC.**
