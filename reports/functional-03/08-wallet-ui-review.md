# 08 — Revisão da Carteira & WalletHeader

- **Fonte autorizada:** leitura estritamente via BFF `GET /api/wallet` (`FINANCIAL_CORE_PG`), com `ownerId` explícito na chave `useQuery(["wallet", ownerId])`.
- **Estados verificados no Player `:3722`:**
  - `WALLET_UNAVAILABLE`: exibido de forma honesta (`Indisponível`) quando o Financial Core não está conectado (sem valores hardcoded substitutos).
  - `WALLET_AVAILABLE` com valor longo (`999.999.999,99 FCRED`): testado via interceptação controlada em **`390×844`** e **`320×568/844`** com **zero overflow horizontal** e truncamento seguro (`tabular-nums`).
  - **Ocultação do saldo (`••••••`):** alternância funcional no bottom sheet mobile / dropdown desktop persistida em preferência visual local (`eb:wallet:hidden`).
  - **Isolamento & Logout:** após logout, `.wh-balance` desaparece e o cache por identidade evita vazamento entre conta A e conta B.
